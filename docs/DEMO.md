# Demo

A two-minute walkthrough for judges: a student replays a class on a phone, asks about it aloud in Hinglish and hears the teacher's own line, shares a doubt that's still unclear without their name, and tries a practice question; the teacher replies from the laptop and the reply reaches the student. One deliberately unanswerable question shows that Echo says when it can't find something.

The demo runs on a **prepared lecture**, recorded and shared before the clock starts. Recording live is not part of the two minutes.

Run it on a deployment of this branch. Production ran 699285f at the last deploy, which has no teacher replies, Start here or practice revisions, so deploy this branch (or use the local production build on a network the phone can reach) first. Two devices:

- **Laptop (teacher),** screen shared, signed in as the teacher.
- **Phone (student),** mirrored or held up to the camera, signed in as a student. Asking aloud needs its microphone.

## Before the clock starts

1. **Teacher (laptop):** create an account as Teacher, "Mrs Sharma". Create a class: name "Class 12", subject "Chemistry". **Record** → topic "Chemical equilibrium" → speak the lecture script below (about 50 seconds), tapping **Mark moment** as you start the Haber process sentence → stop. On the review card, check every part is received and captioned (tap **Retry captions** if one isn't), then tap **Share with Class 12**. If it asks **Share with gaps?**, record again instead.
2. **Teacher:** on the lecture page, open **Key moments**, give the marked moment the title "Haber process", **Save**. Open **Practice** → **Add a practice question**. Question: "If we keep removing ammonia as it forms, which way does the equilibrium shift?" Answer: "Towards ammonia: the system makes more of what was taken away." **Save**. Go back to **Needs a reply** and leave the laptop there.
3. **Phone:** create an account as Student, "Aarav", and join Class 12 with its code (the class page's **Show to class** shows it). Open the lecture once and dismiss "Tap a sentence to replay it or ask" with **Got it**. Tap the mic, stay silent, then tap **Stop**, so the browser asks for the microphone now (a silent recording isn't sent). Go back to the class page.

## The two minutes

| Time | Who | Do | Say |
| --- | --- | --- | --- |
| 0:00 | Phone | Open "Chemical equilibrium". Point at **Start here** above the transcript ("Haber process", **Try this yourself**). Tap the line about pressure → **Ask about this**. Set the answer-language chip to **Hinglish**, tap the mic and ask aloud: "Pressure badhane se equilibrium ammonia ki taraf kyun jaata hai?" Tap **Stop**, fix any word, tap **Ask**. | "Every class becomes a notebook the student can replay. They ask the way they talk, in Hinglish, and can fix what Echo heard first." |
| 0:25 | Phone | The card: **Echo's explanation** in Hinglish, and **From the lecture** with the teacher's line and its time. Tap **Hear it from class**: the sheet steps aside and the teacher says that line, then stops. Tap **Back to answer**. | "The answer comes only from this lecture, and the student hears the exact moment it came from, in the teacher's voice." |
| 0:45 | Phone | Tap **Still unclear**: "Only you can see that." Tap **Ask my class without my name**, adjust the wording. The preview shows what the class will see: the wording and the line, and "Echo's explanation stays private." Tap **Add to class doubts**. | "Still unclear stays private. Sharing is the student's choice, never with their name, and their private answer never goes with it." |
| 1:00 | Laptop | Reload. **Needs a reply** shows the doubt with its time and the start of the line. Tap **Listen** to hear the line, then **Reply**: "4 moles gas se 2 moles ammonia banta hai, isliye zyada pressure ammonia ki taraf le jaata hai. Kal board pe dikhaungi." **Send reply**. The row now reads **Replied in Echo**. | "The teacher sees what to answer first, exactly where in the lecture, but never who asked, and can reply in Echo or tick it off as discussed in class." |
| 1:20 | Phone | Close the card. In **Start here**, tap **Try this yourself**. Type an answer, tap **Compare with your teacher's answer**. "You wrote" and **Teacher's answer** appear; tap **Got it** or **Partly**. | "The student tries first, then sees the teacher's answer. That's how they find out if they really understood." |
| 1:40 | Phone | Type "Who invented the telephone?" and tap **Ask**. The card is labelled "Not found in the lecture's lines" and says "I couldn't find this in the lecture's lines." with no quoted line, and offers **Ask my class without my name**. | "When the lecture's lines don't have it, Echo says so instead of making something up." |
| 1:50 | Phone | Tap back (←), then **My doubts**. The pressure question shows **Your teacher replied**; tap it: the lecture opens on the answer with the teacher's reply under it and **Hear it from class**. | "And the teacher's reply comes back to the student who asked, on their own question." |

If there is time: on the laptop, open **Practice** to show the counts ("1 tried · 1 got it · …") and **Transcript** → **Questions by minute**.

### Lecture script (about 50 seconds)

Speak naturally and say the named terms clearly.

> "Today we'll do chemical equilibrium. Jab reaction equilibrium pe hota hai, forward aur backward reaction ki speed barabar ho jaati hai. Le Chatelier's principle kehta hai ki agar hum system ko disturb karein, toh equilibrium us change ko kam karne ki direction mein shift hota hai. Example lete hain Haber process ka: nitrogen aur hydrogen milke ammonia banate hain. Agar hum pressure badhate hain, toh equilibrium us side jaata hai jahan gas ke moles kam hain, yaani ammonia ki side. Aur kyunki ye reaction exothermic hai, temperature badhane se equilibrium reactants ki side shift hota hai. So remember: the system always opposes the change."

## If something goes wrong

| Problem | What you see | Fallback |
| --- | --- | --- |
| `SARVAM_API_KEY` and `DEEPGRAM_API_KEY` both missing | The mic says "Speech-to-text key not set, so type your doubt instead." | Type the Hinglish question. |
| `GEMINI_API_KEY` missing | "AI key not set, so Echo can't answer doubts yet." Sharing the lecture also failed beforehand. | Fix the key and redeploy before the demo; there is no way round it live. |
| Gemini busy or rate-limited | "Echo couldn't answer just now. Please ask again." | Tap **Try again**: it resends the same question, so nothing is saved twice. |
| The pressure question says "Not found in the lecture's lines" | No quoted line. | Tap the line → **Ask about this** → the quick ask **Explain this simply**. |
| It says "Some of this lecture has no captions yet" | A part wasn't captioned when the lecture was shared. | Use a lecture shared with every part captioned; on the laptop, the draft banner shows any gaps before sharing. |
| The off-topic question gets a cited answer | A quote from the lecture. | Ask something further from chemistry, such as "Who won the last cricket world cup?" |
| The teacher's page doesn't show the doubt, or the phone doesn't show the reply | The page was rendered before the change. | Reload it. |
| The phone was signed out | Sign-in opens. | Sign in again as Aarav; accounts keep their classes and doubts. |

The status banner on teacher screens names anything that isn't configured (on sign-in, only a database that is down); students never see it. `/api/health` shows the same.

## Pre-demo checklist

- [ ] `/api/health` on the demo deployment returns `"ok": true`.
- [ ] The prepared lecture is shared in Class 12, fully captioned, with the "Haber process" key moment titled and the practice question saved.
- [ ] In the last 10 minutes, in a throwaway private window, sign in as another student, join Class 12, ask one question in the lecture and get an answer, to confirm Gemini isn't rate-limited. Close that window.
- [ ] Laptop: the teacher signed in, on the lecture's **Needs a reply** tab.
- [ ] Phone: signed in as Aarav, a member of Class 12, microphone permission granted, on the class page; volume up and a long screen-lock delay.
- [ ] Both devices on working connections, with a hotspot ready.
