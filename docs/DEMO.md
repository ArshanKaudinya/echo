# Demo

A 4-minute walkthrough for judges, on https://echo-pi-eight.vercel.app, with three sessions:

- **Teacher:** a phone, mirrored or held up to the camera.
- **Student A:** a laptop in Chrome, screen shared.
- **Student B:** a private window on the laptop (or a second phone). Sign-in has no password, so a private window is a separate student.

## Before the clock starts

1. **Teacher (phone):** sign in as Teacher, "Mrs Sharma". Create a class: name "Class 11", subject "Chemistry". Note the 6-character class code on the lectures screen.
2. **Student A (laptop):** sign in as Student, "Aarav", and join with the code. In **Settings**, check that the app language is English and **Answers to my doubts** is English.
3. **Student B (private window):** sign in as Student, "Diya", and join with the same code.
4. **Teacher:** open **Record** once so the phone asks for microphone permission now, not during the demo. Stay signed in: signing out loses the class.

## The 4 minutes

| Time | Who | Do | Say |
| --- | --- | --- | --- |
| 0:00 | Teacher | **Record** → topic "Chemical equilibrium" → tap the record button. Speak the script below for about a minute. Lines appear under **Live transcript** as each 30-second part is transcribed. | "A teacher just teaches. Echo records in 30-second parts and transcribes each one while the class goes on." |
| 1:05 | Teacher | Tap stop. "Making the transcript…", then the review card. Tap **Share with Class 11**. | "The teacher checks the transcript and shares it. Students see nothing until then." |
| 1:20 | Student A | **Lectures**: the new lecture has a **New** badge. Open it and press play. The highlighted line follows the audio. | "Students replay the class as a notebook. The line being spoken is highlighted." |
| 1:40 | Student A | Tap the line about pressure → **Ask about this**. The ask box shows "About m:ss". Type "Why does it shift towards ammonia?" and tap **Ask**. | "Any line can be questioned, and Echo knows which line you mean." |
| 2:00 | Student A | The answer appears with the line it came from. Tap **Hear it from class**. | "The answer comes only from this teacher's lecture, and it plays the teacher saying it." |
| 2:15 | Student A | Tap **Still unclear**. The toast says it was added to class doubts anonymously. | "If it still doesn't make sense, it goes to the class doubts without a name." |
| 2:30 | Student B | Open the same lecture. Under **Class doubts** in the Doubts panel (on a phone, **Class doubts · 1**), open Aarav's doubt, read Echo's answer, tap **▲ Me too, take this up in class**. | "Classmates see shared doubts and vote. Nobody, not even the teacher, sees who asked." |
| 2:50 | Teacher | Open the lecture (from the done card, **View lecture**, then reload). Show **Where students got stuck**, **Most-asked moments** ("Asked once") and **Class doubts, by votes** with 1 vote. Tick **Taken up in class**. | "The teacher sees where the class got stuck, as counts, never names, and ticks off what they covered." |
| 3:15 | Student A | **My doubts**: the doubt now reads **Taken up in class**. | "The student knows the teacher took it up." |
| 3:25 | Student A | **Settings** → app language **हिंदी**, **Answers to my doubts** → **Hinglish**. Back in the lecture, tap a line → **Ask about this** → **Give me an example**. | "The whole app works in Hindi, and answers come in Hinglish, the way students actually talk." |
| 3:50 | Student A | The Hinglish answer, with **Hear it from class**. | "Echo turns every class into something a student can replay and question, in their own language." |

### Lecture script (about a minute)

Speak naturally and say the named terms clearly.

> "Today we'll do chemical equilibrium. Jab reaction equilibrium pe hota hai, forward aur backward reaction ki speed barabar ho jaati hai. Le Chatelier's principle kehta hai ki agar hum system ko disturb karein, toh equilibrium us change ko kam karne ki direction mein shift hota hai. Example lete hain Haber process ka: nitrogen aur hydrogen milke ammonia banate hain. Agar hum pressure badhate hain, toh equilibrium us side jaata hai jahan gas ke moles kam hain, yaani ammonia ki side. Aur kyunki ye reaction exothermic hai, temperature badhane se equilibrium reactants ki side shift hota hai. So remember: the system always opposes the change."

## If something goes wrong

| Problem | What you see | Fallback |
| --- | --- | --- |
| `DEEPGRAM_API_KEY` missing | The record screen shows "Speech-to-text key not set". Parts save their audio but no lines appear. The mic in the ask bar says to type instead. | Switch to the backup lecture (below). Type questions. |
| `GEMINI_API_KEY` missing | **Share** fails with "Embeddings key not set (GEMINI_API_KEY)… It stays a draft." Asking shows "Embeddings key not set… Echo can't answer until it is added." | Fix the key and redeploy before the demo; there is no way round it live. |
| Gemini busy or rate-limited | "Echo couldn't answer just now. Please ask again." | Ask again after a few seconds. |
| The answer says the lecture doesn't cover it | No cited line; **Hear it from class** plays the line you asked about. | Ask about a line you actually taught. |
| Network drops on the phone while recording | Parts show as still sending. After 4 failures on one part, **Finish without the last part(s)** appears. | Keep talking; parts wait on the phone and resend. Tap Finish if needed and share. |
| The teacher's chart is empty | The page was rendered before the question. | Reload the lecture page. |
| Live recording fails | | Use the backup lecture and continue from 1:20. |

The status banner at the top of every screen names anything that isn't configured; `/api/health` shows the same.

## Pre-demo checklist

- [ ] `https://echo-pi-eight.vercel.app/api/health` returns `"ok": true` (database, storage, speech-to-text, language model, embeddings, session secret).
- [ ] In the last 10 minutes, ask one question in the backup lecture and get an answer, to confirm Gemini isn't rate-limited.
- [ ] Don't rehearse sharing more than a few times on the demo teacher: publishing is limited to 10 per teacher per hour.
- [ ] Backup lecture: recorded and shared in the same class with the same script, and both students have opened it.
- [ ] Phone: volume up, microphone permission granted, screen-lock delay long enough. Keep the record screen in front while recording.
- [ ] Laptop: Chrome, signed in as Student A, a private window signed in as Student B.
- [ ] Both devices on working connections, with a hotspot ready.
