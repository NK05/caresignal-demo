from collections.abc import Generator
from datetime import UTC, datetime

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.content import patient_text
from app.database import get_db
from app.main import app
from app.models import (
    BloodPressureReading,
    DeliveryStatus,
    Language,
    PatientMessage,
    ReadingSubmission,
    ReviewTask,
)
from app.schemas import ReadingExtraction
from app.seed import USER_IDS, seed_demo_data
from app.services.ai_extraction import ProviderExtraction, get_extraction_provider
from app.services.whatsapp import get_whatsapp_gateway

NOW = datetime(2026, 7, 18, 10, tzinfo=UTC)


class FakeProvider:
    def __init__(self) -> None:
        self.extraction = ReadingExtraction(
            language=Language.NDEBELE,
            systolic=170,
            diastolic=108,
            measurement_time_text="2026-07-18T11:30:00+02:00",
            medication_taken="yes",
            missed_medication_reason=None,
            context_codes=["rested"],
            unstructured_note=None,
            missing_fields=[],
            ambiguities=[],
            requires_confirmation=True,
        )

    def extract(self, **_kwargs: object) -> ProviderExtraction:
        return ProviderExtraction(
            extraction=self.extraction,
            request_id="resp_cs011_synthetic",
        )


class FakeGateway:
    configured = False
    webhook_configured = False

    def verify_token(self, _supplied_token: str) -> bool:
        return False

    def verify_signature(self, _body: bytes, _signature: str | None) -> bool:
        return False

    def patient_for_sender(self, _db: Session, _sender: str):  # noqa: ANN201
        return None

    def destination_for_patient(self, _patient):  # noqa: ANN001, ANN201
        return None

    def send_text(self, *, destination: str, content: str) -> str:
        raise AssertionError(f"Unexpected delivery to {destination}: {content}")


@pytest.fixture
def conversation_client(
    db_session: Session,
) -> Generator[tuple[TestClient, FakeProvider, FakeGateway], None, None]:
    seed_demo_data(db_session, now=NOW)
    db_session.commit()
    provider = FakeProvider()
    gateway = FakeGateway()

    def override_database() -> Generator[Session, None, None]:
        yield db_session

    app.dependency_overrides[get_db] = override_database
    app.dependency_overrides[get_extraction_provider] = lambda: provider
    app.dependency_overrides[get_whatsapp_gateway] = lambda: gateway
    client = TestClient(app)
    try:
        yield client, provider, gateway
    finally:
        app.dependency_overrides.clear()


def _headers(user: str = "rudo") -> dict[str, str]:
    return {"X-Demo-Session": USER_IDS[user]}


def _count(db: Session, model: type) -> int:
    return db.scalar(select(func.count()).select_from(model)) or 0


def test_simulator_message_creates_history_and_pending_confirmation_only(
    conversation_client: tuple[TestClient, FakeProvider, FakeGateway],
    db_session: Session,
) -> None:
    client, _provider, gateway = conversation_client
    # A configured Meta adapter must not make the browser-based channel claim to be live WhatsApp.
    gateway.configured = True
    initial = {
        "submissions": _count(db_session, ReadingSubmission),
        "readings": _count(db_session, BloodPressureReading),
        "tasks": _count(db_session, ReviewTask),
    }

    response = client.post(
        "/api/v1/patient/conversation/messages",
        headers=_headers(),
        json={
            "message": (
                "I-BP yami ngu-170 over 108 ngo-11:30. Ngiwathathile amaphilisi, bengiphumule."
            )
        },
    )

    assert response.status_code == 200
    body = response.json()
    assert body["conversation"]["channel_label"] == "WhatsApp-compatible simulator"
    assert body["conversation"]["real_whatsapp_configured"] is False
    assert [item["message_type"] for item in body["conversation"]["messages"]] == [
        "patient",
        "system",
    ]
    assert body["extraction"]["status"] == "ready_for_confirmation"
    assert body["conversation"]["pending_submission"]["status"] == "pending_confirmation"
    assert _count(db_session, ReadingSubmission) == initial["submissions"] + 1
    assert _count(db_session, BloodPressureReading) == initial["readings"]
    assert _count(db_session, ReviewTask) == initial["tasks"]
    assert _count(db_session, PatientMessage) == 2

    care_messages = client.get("/api/v1/patient/messages", headers=_headers())
    assert care_messages.status_code == 200
    assert care_messages.json() == []


def test_simulator_confirmation_runs_rules_only_after_explicit_action(
    conversation_client: tuple[TestClient, FakeProvider, FakeGateway],
    db_session: Session,
) -> None:
    client, _provider, _gateway = conversation_client
    sent = client.post(
        "/api/v1/patient/conversation/messages",
        headers=_headers(),
        json={"message": "I-BP yami ngu-170 over 108 ngo-11:30. Ngiwathathile amaphilisi."},
    ).json()
    submission_id = sent["conversation"]["pending_submission"]["id"]
    readings_before = _count(db_session, BloodPressureReading)

    response = client.post(
        f"/api/v1/patient/conversation/submissions/{submission_id}/confirm",
        headers=_headers(),
    )

    assert response.status_code == 200
    body = response.json()
    assert body["care_team_notified"] is True
    assert body["acknowledgement"] == patient_text(Language.NDEBELE, "confirmed_notified")
    assert body["conversation"]["pending_submission"] is None
    assert body["conversation"]["messages"][-2]["content"] == patient_text(
        Language.NDEBELE, "confirm_command"
    )
    assert body["conversation"]["messages"][-1]["message_type"] == "system"
    assert _count(db_session, BloodPressureReading) == readings_before + 1


def test_text_confirmation_is_handled_deterministically_without_reextracting(
    conversation_client: tuple[TestClient, FakeProvider, FakeGateway],
    db_session: Session,
) -> None:
    client, provider, _gateway = conversation_client
    call_count = 0
    original_extract = provider.extract

    def counted_extract(**kwargs: object) -> ProviderExtraction:
        nonlocal call_count
        call_count += 1
        return original_extract(**kwargs)

    provider.extract = counted_extract  # type: ignore[method-assign]
    client.post(
        "/api/v1/patient/conversation/messages",
        headers=_headers(),
        json={"message": "Synthetic BP 170 over 108 at 11:30, medication taken."},
    )
    readings_before = _count(db_session, BloodPressureReading)

    response = client.post(
        "/api/v1/patient/conversation/messages",
        headers=_headers(),
        json={"message": "CONFIRM"},
    )

    assert response.status_code == 200
    assert response.json()["extraction"] is None
    assert response.json()["conversation"]["pending_submission"] is None
    assert response.json()["conversation"]["messages"][-1]["content"] == patient_text(
        Language.NDEBELE, "confirmed_notified"
    )
    assert call_count == 1
    assert _count(db_session, BloodPressureReading) == readings_before + 1


@pytest.mark.parametrize(
    ("user", "command", "language", "response_key"),
    [
        ("rudo", "Qinisekisa ukubalwa", Language.NDEBELE, "confirmed_notified"),
        ("tawanda", "Simbisa kuverengwa", Language.SHONA, "confirmed"),
    ],
)
def test_localized_confirmation_commands_use_localized_fixed_response(
    conversation_client: tuple[TestClient, FakeProvider, FakeGateway],
    user: str,
    command: str,
    language: Language,
    response_key: str,
) -> None:
    client, _provider, _gateway = conversation_client
    client.post(
        "/api/v1/patient/conversation/messages",
        headers=_headers(user),
        json={"message": "Synthetic complete BP message."},
    )

    response = client.post(
        "/api/v1/patient/conversation/messages",
        headers=_headers(user),
        json={"message": command},
    )

    assert response.status_code == 200
    assert response.json()["conversation"]["messages"][-1]["content"] == patient_text(
        language, response_key
    )


def test_simulator_cancellation_erases_unconfirmed_values(
    conversation_client: tuple[TestClient, FakeProvider, FakeGateway],
    db_session: Session,
) -> None:
    client, _provider, _gateway = conversation_client
    sent = client.post(
        "/api/v1/patient/conversation/messages",
        headers=_headers(),
        json={"message": "Synthetic BP 170 over 108 at 11:30, medication taken."},
    ).json()
    submission_id = sent["conversation"]["pending_submission"]["id"]
    readings_before = _count(db_session, BloodPressureReading)

    response = client.post(
        f"/api/v1/patient/conversation/submissions/{submission_id}/cancel",
        headers=_headers(),
    )

    assert response.status_code == 200
    assert response.json()["conversation"]["pending_submission"] is None
    submission = db_session.get(ReadingSubmission, submission_id)
    assert submission is not None
    assert submission.original_message is None
    assert submission.candidate_payload == {}
    assert _count(db_session, BloodPressureReading) == readings_before


def test_conversation_requires_patient_role_and_is_patient_isolated(
    conversation_client: tuple[TestClient, FakeProvider, FakeGateway],
) -> None:
    client, _provider, _gateway = conversation_client
    assert client.get("/api/v1/patient/conversation").status_code == 401
    assert client.get("/api/v1/patient/conversation", headers=_headers("doctor")).status_code == 403

    client.post(
        "/api/v1/patient/conversation/messages",
        headers=_headers(),
        json={"message": "Synthetic Ndebele message."},
    )
    other = client.get("/api/v1/patient/conversation", headers=_headers("tawanda"))
    assert other.status_code == 200
    assert other.json()["messages"] == []
    assert other.json()["pending_submission"] is None


def test_delivery_state_is_projected_in_conversation_history(
    conversation_client: tuple[TestClient, FakeProvider, FakeGateway],
    db_session: Session,
) -> None:
    client, _provider, _gateway = conversation_client
    message = PatientMessage(
        patient_id="11000000-0000-4000-8000-000000000002",
        direction="outbound",
        channel="whatsapp_simulator",
        language="nd",
        content="Synthetic care-team message.",
        generation_type="clinician_authored",
        approval_status="sent",
        delivery_status=DeliveryStatus.DELIVERED,
        task_id="51000000-0000-4000-8000-000000000001",
        sent_at=NOW,
    )
    db_session.add(message)
    db_session.commit()

    response = client.get("/api/v1/patient/conversation", headers=_headers())

    assert response.status_code == 200
    projected = response.json()["messages"][0]
    assert projected["message_type"] == "care_team"
    assert projected["delivery_status"] == "delivered"


@pytest.mark.parametrize(
    "approval,delivery,sent_at",
    [
        ("draft", "not_sent", None),
        ("approved", "not_sent", None),
        ("approved", "delivery_failed", None),
        ("sent", "delivery_failed", NOW),
        ("sent", "not_sent", NOW),
        ("sent", "sent", None),
    ],
)
def test_patient_history_excludes_unsent_or_failed_outbound_records(
    conversation_client, db_session, approval, delivery, sent_at
):
    client, _provider, _gateway = conversation_client
    private = PatientMessage(
        patient_id="11000000-0000-4000-8000-000000000004",
        direction="outbound",
        channel="whatsapp_simulator",
        language="en",
        content="Synthetic hidden response.",
        generation_type="clinician_authored",
        approval_status=approval,
        delivery_status=delivery,
        sent_at=sent_at,
        task_id="51000000-0000-4000-8000-000000000001",
    )
    db_session.add(private)
    db_session.commit()
    headers = _headers("nomsa")
    assert client.get("/api/v1/patient/conversation", headers=headers).json()["messages"] == []
    assert (
        client.get("/api/v1/patient/follow-up", headers=headers).json()["latest_care_message"]
        is None
    )


@pytest.mark.parametrize("language", ["en", "sn", "nd"])
def test_prepared_example_is_localized_owned_and_requires_confirmation(
    conversation_client, db_session, monkeypatch, language
):
    from app.services.conversations import DEMO_EXAMPLES

    client, provider, _gateway = conversation_client

    def unexpected_provider(**_kwargs):
        raise AssertionError("Prepared examples must not call AI")

    monkeypatch.setattr(provider, "extract", unexpected_provider)
    headers = _headers("rudo")
    assert (
        client.patch(
            "/api/v1/patient/preferences", headers=headers, json={"preferred_language": language}
        ).status_code
        == 200
    )
    before_readings = _count(db_session, BloodPressureReading)
    before_tasks = _count(db_session, ReviewTask)
    assert client.post("/api/v1/patient/conversation/example").status_code == 401
    assert (
        client.post("/api/v1/patient/conversation/example", headers=_headers("doctor")).status_code
        == 403
    )
    response = client.post("/api/v1/patient/conversation/example", headers=headers)
    assert response.status_code == 200, response.text
    state = response.json()
    assert state["pending_source"] == "demo_script"
    assert state["messages"][0]["content"] == DEMO_EXAMPLES[Language(language)]
    assert all(row["language"] == language for row in state["messages"])
    assert state["messages"][1]["content"] == patient_text(Language(language), "ready")
    pending = state["pending_submission"]
    assert _count(db_session, BloodPressureReading) == before_readings
    assert _count(db_session, ReviewTask) == before_tasks
    reloaded = client.get("/api/v1/patient/conversation", headers=headers).json()
    assert reloaded["pending_source"] == "demo_script"
    assert reloaded["pending_submission"]["id"] == pending["id"]
    assert client.post("/api/v1/patient/conversation/example", headers=headers).status_code == 409
    assert (
        client.get("/api/v1/patient/conversation", headers=_headers("tariro")).json()[
            "pending_submission"
        ]
        is None
    )
    action = f"/api/v1/patient/conversation/submissions/{pending['id']}/confirm"
    assert client.post(action, headers=_headers("tariro")).status_code == 404
    confirmed = client.post(action, headers=headers)
    assert confirmed.status_code == 200, confirmed.text
    assert _count(db_session, BloodPressureReading) == before_readings + 1
    body = confirmed.json()
    assert body["conversation"]["pending_submission"] is None
    assert body["acknowledgement"] == patient_text(
        Language(language), "confirmed_notified" if body["care_team_notified"] else "confirmed"
    )
    if language == "sn":
        assert body["care_team_notified"] is True


def test_prepared_example_cancellation_does_not_save_a_reading(conversation_client, db_session):
    client, _provider, _gateway = conversation_client
    before = _count(db_session, BloodPressureReading)
    state = client.post("/api/v1/patient/conversation/example", headers=_headers()).json()
    pending_id = state["pending_submission"]["id"]
    cancelled = client.post(
        f"/api/v1/patient/conversation/submissions/{pending_id}/cancel", headers=_headers()
    )
    assert cancelled.status_code == 200
    assert cancelled.json()["acknowledgement"] == patient_text(Language.NDEBELE, "cancelled")
    assert _count(db_session, BloodPressureReading) == before


def test_conversation_confirmation_replay_has_no_message_or_audit_side_effects(
    conversation_client, db_session
):
    from app.models import AuditEvent

    client, _provider, _gateway = conversation_client
    state = client.post("/api/v1/patient/conversation/example", headers=_headers()).json()
    url = f"/api/v1/patient/conversation/submissions/{state['pending_submission']['id']}/confirm"
    first = client.post(url, headers=_headers())
    assert first.status_code == 200
    before = {
        model.__name__: _count(db_session, model)
        for model in (PatientMessage, AuditEvent, BloodPressureReading, ReviewTask)
    }
    replay = client.post(url, headers=_headers())
    assert replay.status_code == 200
    assert replay.json() == first.json()
    assert {
        model.__name__: _count(db_session, model)
        for model in (PatientMessage, AuditEvent, BloodPressureReading, ReviewTask)
    } == before


@pytest.mark.parametrize("language", ["sn", "nd"])
def test_conversation_sample_can_be_corrected_offline_then_confirmed(
    conversation_client, db_session, monkeypatch, language
):
    client, provider, _gateway = conversation_client

    def unexpected(**_kwargs):
        raise AssertionError("Correction must not use AI")

    monkeypatch.setattr(provider, "extract", unexpected)
    headers = _headers()
    client.patch(
        "/api/v1/patient/preferences", headers=headers, json={"preferred_language": language}
    )
    before = _count(db_session, BloodPressureReading)
    state = client.post("/api/v1/patient/conversation/example", headers=headers).json()
    original = state["pending_submission"]
    payload = dict(original["candidate_payload"])
    payload.pop("requires_confirmation")
    payload["systolic"] = 140
    url = f"/api/v1/patient/submissions/{original['id']}/correct"
    assert client.post(url, headers=_headers("tariro"), json=payload).status_code == 404
    response = client.post(url, headers=headers, json=payload)
    assert response.status_code == 201
    revised = response.json()["revised_submission"]
    assert revised["channel"] == "whatsapp_simulator"
    assert _count(db_session, BloodPressureReading) == before
    reloaded = client.get("/api/v1/patient/conversation", headers=headers).json()
    assert reloaded["pending_source"] == "structured"
    assert reloaded["pending_submission"]["id"] == revised["id"]
    assert reloaded["pending_submission"]["candidate_payload"]["systolic"] == 140
    confirmation = client.post(
        f"/api/v1/patient/conversation/submissions/{revised['id']}/confirm", headers=headers
    )
    assert confirmation.status_code == 200
    assert _count(db_session, BloodPressureReading) == before + 1


@pytest.mark.parametrize(
    "language,command", [("en", "correct"), ("sn", "gadzirisa"), ("nd", "lungisa")]
)
def test_typed_correction_preserves_candidate_and_recovers_intent(
    conversation_client, db_session, monkeypatch, language, command
):
    client, provider, _gateway = conversation_client

    def offline(**_kwargs):
        raise RuntimeError("Deliberately offline extraction")

    monkeypatch.setattr(provider, "extract", offline)
    headers = _headers()
    client.patch(
        "/api/v1/patient/preferences", headers=headers, json={"preferred_language": language}
    )
    before = (_count(db_session, BloodPressureReading), _count(db_session, ReviewTask))
    prepared = client.post("/api/v1/patient/conversation/example", headers=headers).json()
    pending = prepared["pending_submission"]
    requested = client.post(
        "/api/v1/patient/conversation/messages", headers=headers, json={"message": command}
    )
    assert requested.status_code == 200
    state = requested.json()["conversation"]
    assert state["pending_submission"] == pending
    assert state["correction_requested"] is True
    reloaded = client.get("/api/v1/patient/conversation", headers=headers).json()
    assert reloaded["correction_requested"] is True
    assert reloaded["pending_submission"]["id"] == pending["id"]
    other = client.get("/api/v1/patient/conversation", headers=_headers("tariro")).json()
    assert other["correction_requested"] is False
    failed = client.post(
        "/api/v1/patient/conversation/messages",
        headers=headers,
        json={"message": "Synthetic corrected reading"},
    )
    assert failed.status_code == 200
    assert failed.json()["extraction"]["status"] == "fallback_required"
    assert failed.json()["conversation"]["pending_submission"] == pending
    assert (_count(db_session, BloodPressureReading), _count(db_session, ReviewTask)) == before


@pytest.mark.parametrize("replacement_mode", ["invalid", "ambiguous", "valid"])
def test_text_replacement_preserves_original_until_valid(
    conversation_client, db_session, replacement_mode
):
    from app.models import AuditEvent, SubmissionStatus

    client, provider, _gateway = conversation_client
    headers = _headers()
    original = client.post("/api/v1/patient/conversation/example", headers=headers).json()[
        "pending_submission"
    ]
    before = (_count(db_session, BloodPressureReading), _count(db_session, ReviewTask))
    for _ in range(2):
        assert (
            client.post(
                "/api/v1/patient/conversation/messages",
                headers=headers,
                json={"message": "lungisa"},
            ).status_code
            == 200
        )
    events = db_session.scalars(
        select(AuditEvent).where(
            AuditEvent.entity_id == original["id"],
            AuditEvent.event_type == "reading_submission.correction_requested",
        )
    ).all()
    assert len(events) == 1
    if replacement_mode == "invalid":
        provider.extraction = provider.extraction.model_copy(update={"systolic": 0})
    elif replacement_mode == "ambiguous":
        provider.extraction = provider.extraction.model_copy(
            update={"ambiguities": ["Synthetic ambiguity"]}
        )
    replacement = "Synthetic replacement BP170 over108, medication taken, measured now."
    response = client.post(
        "/api/v1/patient/conversation/messages", headers=headers, json={"message": replacement}
    )
    assert response.status_code == 200
    result = response.json()
    assert (_count(db_session, BloodPressureReading), _count(db_session, ReviewTask)) == before
    record = db_session.get(ReadingSubmission, original["id"])
    if replacement_mode != "valid":
        assert result["conversation"]["pending_submission"] == original
        assert result["conversation"]["correction_requested"] is True
        assert record.status is SubmissionStatus.PENDING_CONFIRMATION
    else:
        revised = result["conversation"]["pending_submission"]
        assert revised["id"] != original["id"]
        assert revised["channel"] == original["channel"]
        assert result["conversation"]["correction_requested"] is False
        assert result["conversation"]["pending_source"] == "ai"
        assert record.status is SubmissionStatus.CORRECTED
        assert record.candidate_payload == {}
        revised_record = db_session.get(ReadingSubmission, revised["id"])
        assert revised_record.model_request_id == "resp_cs011_synthetic"
        assert revised_record.original_message == replacement
        confirmed = client.post(
            f"/api/v1/patient/conversation/submissions/{revised['id']}/confirm", headers=headers
        )
        assert confirmed.status_code == 200
        assert _count(db_session, BloodPressureReading) == before[0] + 1


def test_correction_request_still_allows_explicit_cancel(
    conversation_client, db_session, monkeypatch
):
    client, provider, _gateway = conversation_client

    def unexpected(**_kwargs):
        raise AssertionError("Commands must not use AI")

    monkeypatch.setattr(provider, "extract", unexpected)
    headers = _headers()
    original = client.post("/api/v1/patient/conversation/example", headers=headers).json()[
        "pending_submission"
    ]
    before = _count(db_session, BloodPressureReading)
    client.post(
        "/api/v1/patient/conversation/messages", headers=headers, json={"message": "lungisa"}
    )
    cancelled = client.post(
        "/api/v1/patient/conversation/messages", headers=headers, json={"message": "khansela"}
    )
    assert cancelled.status_code == 200
    assert cancelled.json()["conversation"]["pending_submission"] is None
    assert cancelled.json()["conversation"]["correction_requested"] is False
    assert db_session.get(ReadingSubmission, original["id"]).candidate_payload == {}
    assert _count(db_session, BloodPressureReading) == before


def test_web_send_retry_key_is_patient_scoped_and_has_no_duplicate_effects(
    conversation_client, db_session
):
    from app.models import AuditEvent

    client, _provider, _gateway = conversation_client
    payload = {
        "message": "Synthetic retry-safe reading",
        "client_message_id": "80de4cd1-5433-45e9-bc3c-b5f82384f3b2",
    }
    first = client.post("/api/v1/patient/conversation/messages", headers=_headers(), json=payload)
    assert first.status_code == 200
    before = {
        m.__name__: _count(db_session, m)
        for m in (PatientMessage, AuditEvent, ReadingSubmission, BloodPressureReading, ReviewTask)
    }
    replay = client.post("/api/v1/patient/conversation/messages", headers=_headers(), json=payload)
    assert replay.status_code == 200
    assert replay.json()["duplicate_provider_message"] is True
    assert replay.json()["conversation"] == first.json()["conversation"]
    assert {
        m.__name__: _count(db_session, m)
        for m in (PatientMessage, AuditEvent, ReadingSubmission, BloodPressureReading, ReviewTask)
    } == before
    assert (
        first.json()["conversation"]["messages"][0]["client_message_id"]
        == payload["client_message_id"]
    )
    other = client.post(
        "/api/v1/patient/conversation/messages", headers=_headers("tariro"), json=payload
    )
    assert other.status_code == 200
    assert other.json()["duplicate_provider_message"] is False
    assert (
        other.json()["conversation"]["messages"][0]["message_id"]
        != first.json()["conversation"]["messages"][0]["message_id"]
    )
    assert (
        client.post(
            "/api/v1/patient/conversation/messages",
            headers=_headers(),
            json={"message": "Synthetic invalid key", "client_message_id": "invalid"},
        ).status_code
        == 422
    )
