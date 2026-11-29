# Demo

A two-minute walkthrough for judges: a student replays a class, asks about it aloud, gets help that stays private until they choose to share, and tries a new example; the teacher sees the shared doubt without a name.

The demo runs on a **prepared lecture**, recorded and shared before the clock starts. Recording live is not part of the two minutes.

Run it on a deployment of this branch (production is https://echo-pi-eight.vercel.app), with two devices:

- **Laptop (teacher),** screen shared, signed in as the teacher.
- **Phone (student),** mirrored or held up to the camera, signed in as a student. Asking aloud needs its microphone.

## Before the clock starts

1. **Teacher (laptop):** sign in as Teacher, "Mrs Sharma". Create a class: name "Class 12", subject "Chemistry". **Record** → topic "Chemical equilibrium" → speak the lecture script below (about 50 seconds) → stop. On the review card, wait until every part is received and captioned (tap **Retry captions** if one isn't), then tap **Share with Class 12**. Stay signed in: signing out loses the class.
2. **Teacher:** on the lecture's Overview, tap **Add a practice question**. Question: "If we keep removing ammonia as it forms, which way does the equilibrium shift?" Answer: "Towards ammonia: the system makes more of what was taken away." **Save**. Leave the laptop on the class page, where **Doubts to take up in class** will show the shared doubt.
3. **Phone:** sign in as Student, "Aarav", and join Class 12 with its code (the class page's **Show to class** shows it). Open the lecture once, dismiss "Tap a sentence to replay it or ask" with **Got it**, tap the mic and stay silent, then tap **Stop**, so the browser asks for the microphone now (a silent recording isn't sent). Go back to the class page.

## The two minutes

| Time | Who | Do | Say |
| --- | --- | --- | --- |
| 0:00 | Phone | Open "Chemical equilibrium". Tap the line about pressure, then **Play from here**. Let one sentence play, then pause. | "Every class becomes a notebook the student can replay, in the teacher's own voice." |
| 0:15 | Phone | In the ask bar, set the answer-language chip to **Hinglish**. Tap the same line → **Ask about this**. Tap the mic and ask aloud: "Pressure badhane se equilibrium ammonia ki taraf kyun jaata hai?" Tap **Stop**. The words land in the field; fix any word, then tap **Ask**. | "Students ask the way they talk, in Hinglish, and can fix what Echo heard before asking." |
| 0:40 | Phone | The answer card: a Hinglish answer, the teacher's line quoted, and **Hear it from class**. Tap it: the teacher says the line. | "The answer comes only from this lecture, and shows the exact line it came from." |
| 0:55 | Phone | Type "Who invented the telephone?" and tap **Ask**. The card says **Not in this lecture** and offers **Ask my class without my name**. | "When the lecture doesn't cover it, Echo says so instead of making something up." |
| 1:10 | Phone | Tap back (←), then **My doubts**, then the Hinglish question: the lecture opens on its answer. Tap **Still unclear**: "Only you can see that." Tap **Ask my class without my name**, adjust the wording, tap **Add to class doubts**. | "Still unclear stays private. Sharing is the student's choice, and it never carries their name." |
| 1:30 | Laptop | Reload the class page. Under **Doubts to take up in class**, the doubt shows with the time and the start of the line it was asked about. | "The teacher sees what to take up, and exactly where in the lecture, but never who asked." |
| 1:40 | Phone | Scroll to the end of the transcript: **Try a new example**. Type or say an answer, tap **Check my answer**. "You wrote" and **Teacher's answer** appear; under "How did yours compare?" tap **Got it** or **Partly**. | "The student tries first, then sees the teacher's answer. That's how they find out if they really understood." |

If there is time: reload the lecture's Overview on the laptop to show the practice counts ("1 tried · 1 got it · …") and **Questions by minute**.

### Lecture script (about 50 seconds)

Speak naturally and say the named terms clearly.

> "Today we'll do chemical equilibrium. Jab reaction equilibrium pe hota hai, forward aur backward reaction ki speed barabar ho jaati hai. Le Chatelier's principle kehta hai ki agar hum system ko disturb karein, toh equilibrium us change ko kam karne ki direction mein shift hota hai. Example lete hain Haber process ka: nitrogen aur hydrogen milke ammonia banate hain. Agar hum pressure badhate hain, toh equilibrium us side jaata hai jahan gas ke moles kam hain, yaani ammonia ki side. Aur kyunki ye reaction exothermic hai, temperature badhane se equilibrium reactants ki side shift hota hai. So remember: the system always opposes the change."

## If something goes wrong

| Problem | What you see | Fallback |
| --- | --- | --- |
| `DEEPGRAM_API_KEY` missing | The mic says "Speech-to-text key not set, so type your doubt instead." | Type the Hinglish question. |
| `GEMINI_API_KEY` missing | "AI key not set, so Echo can't answer doubts yet." Sharing the lecture also failed beforehand. | Fix the key and redeploy before the demo; there is no way round it live. |
| Gemini busy or rate-limited | "Echo couldn't answer just now. Please ask again." | Tap **Try again**: it resends the same question, so nothing is saved twice. |
| The pressure question says "Not in this lecture" | No quoted line. | Tap the line → **Ask about this** → the quick ask **Explain this simply**. |
| The off-topic question gets a cited answer | A quote from the lecture. | Ask something further from chemistry, such as "Who won the last cricket world cup?" |
| The teacher's page doesn't show the doubt | The page was rendered before the share. | Reload it. |
| The phone was signed out | Sign-in opens. | Sign in again as a new student and join with the code; the earlier questions belong to the old account. |

The status banner on sign-in and teacher screens names anything that isn't configured; students never see it. `/api/health` shows the same.

## Pre-demo checklist

- [ ] `/api/health` on the demo deployment returns `"ok": true`.
- [ ] The prepared lecture is shared in Class 12, fully captioned, with its practice question saved.
- [ ] In the last 10 minutes, in a throwaway private window, sign in as another student, join Class 12, ask one question in the lecture and get an answer, to confirm Gemini isn't rate-limited. Close that window.
- [ ] Laptop: the teacher window on the Class 12 page.
- [ ] Phone: signed in as Aarav, a member of Class 12, microphone permission granted, on the class page; volume up and a long screen-lock delay.
- [ ] Both devices on working connections, with a hotspot ready.
