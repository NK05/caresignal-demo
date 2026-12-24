# Follow one reading in two minutes

This is a fictional case. Use the [local demo](../README.md#run-locally) or follow the screenshots below. If you’ve tried the demo before and want to start over, open **Demo settings → Reset fictional data → Confirm reset**. This clears the previous activity in your demo database.

## 1. What gets saved?

Choose **Tariro Moyo → Continue as patient → Record blood pressure**. Enter **186 / 122** as the fictional example, use the current measurement time and select **Review reading**.

![The patient can still correct a pending reading](images/pending.png)

Look at the latest confirmed reading. It hasn’t changed yet. Choose **Confirm and save**. Tariro’s history now includes the new reading and she sees that the care team has been notified.

## 2. Who takes responsibility?

Choose **Switch to the clinician demo**, keep **Dr Chipo Moyo** selected and choose **Continue as clinician**. Open **CS-PAT-001** in the queue.

![The review queue after Tariro confirms her reading](images/queue.png)

Under **Rule evidence**, compare the values with the ones Tariro confirmed. Choose **Assign task → Acknowledge task → Start review**.

![The confirmed reading and the rule that flagged it](images/evidence.png)

## 3. When can Tariro see the reply?

Under **Clinician-authored message**, try this reply.

> Hello Tariro, thanks for sending your reading. Our team has reviewed it and marked this follow-up as complete.

Choose **Save message draft**, then **Approve message**. The reply is still visible only to the care team. Choose **Send in simulator**, then **Resolve task**. The timeline shows the separate steps, most recent first.

![Timeline from case creation through resolution](images/review.png)

Choose **Return to the patient view**. Tariro can now see the reply. To check what someone else sees, use the CareSignal link to return to the home page and switch to **Rudo Ncube**. Tariro’s reply stays in her own account.

![The reply appears in Tariro’s workspace](images/reply.png)

## Try the conversation simulator

Open **Conversation demo** from the patient screen. Choose [chiShona](images/sn-conversation.png) or [isiNdebele](images/nd-conversation.png) and try a prepared example. Correct a detail and review it again before confirming. The translations are provisional.

You can also type a short fictional message and refresh the same tab without sending. The draft can be recovered for up to 24 hours. Clear it when you finish.

[Return to CareSignal](../README.md) · [Read the automated scenario](../tests/e2e/closed-loop.spec.ts)
