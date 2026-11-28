# Demo

A 4-minute walkthrough for judges with two devices, both on https://echo-pi-eight.vercel.app:

- **Teacher:** a laptop in Chrome, screen shared.
- **Student A:** a phone, held up or mirrored.
- **Student B:** a private window on the laptop (or a second phone). Sign-in has no password, so a private window is a separate student.

## Before the clock starts

1. **Teacher (laptop):** sign in as Teacher, for example "Mrs Sharma". Create a class, "Class 11 Chemistry". Note the 6-character code shown at the top of the class screen.
2. **Student A (phone):** sign in as Student, "Aarav". Join with the code. Tap "+ Home language" and choose Hindi; Echo confirms "Echo now listens for English and Hindi." Hold the mic once so the browser asks for microphone permission now, not during the demo.
3. **Student B (private window):** sign in as Student, "Diya", and join with the same code.
4. **Teacher:** stay signed in for the whole demo. Signing out loses access to the class.

## The 4 minutes

| Time | Who | Do | Say |
| --- | --- | --- | --- |
| 0:00 | Teacher | Record tab → topic "Chemical equilibrium" → Start class. Speak the script below for about a minute. | "A teacher just teaches. Echo records in 30-second parts and transcribes each one while the class goes on." |
| 1:05 | Teacher | Point at the timer, the level meter and the "Recorded parts" list, where each part turns to "Transcribed". | "If the network drops, the parts wait on this laptop and upload when it's back." |
| 1:15 | Teacher | End class. The review screen opens with each part's time, transcript and audio. Tap Publish. | "The teacher reviews, deletes anything private, and publishes. Only then can students ask about it." |
| 1:30 | Teacher | Reload the page after a few seconds: "Terms Echo listens for" shows terms such as Le Chatelier's principle and Haber process. If it still says Echo hasn't learned them, tap Build glossary. | "Echo picked out the subject terms itself, so it hears them correctly when students mispronounce them." |
| 1:45 | Student A | Hold the mic (it buzzes when recording starts), ask "Pressure badhane se equilibrium kis side shift hota hai?", let go. | "Students ask the way they talk, in Hinglish or any of seven Indian languages mixed with English." |
| 2:00 | Student A | Listen to the spoken answer. Ignore the offer to post it for now. | "The answer comes only from this teacher's lecture, in the same language mix as the question." |
| 2:15 | Student A | Tap the reference card under the answer. The lecture plays from that moment. | "Every answer shows where in class it came from, and plays the teacher explaining it." |
| 2:30 | Student A | Tap "Give me an example". | "Follow-ups keep the conversation going without asking again." |
| 2:45 | Student A | Hold the mic: "Photosynthesis mein kya hota hai?" Echo says it wasn't covered and offers the textbook. Hold the mic and say "haan". | "When the class never covered it, Echo says so instead of guessing." |
| 3:00 | Student A | The textbook answer arrives with a "Not from class" badge, then Echo asks to post the doubt anonymously. Hold the mic and say "haan". | "Yes and no work by voice in Hindi and other languages. The doubt is posted without a name." |
| 3:10 | Student B | Hold the mic and ask "Le Chatelier's principle kya kehta hai?" Then open Doubt Wall and tap "Me too" on Aarav's doubt. | "Classmates see shared doubts and tap Me too. Nobody, not even the teacher, sees who posted." |
| 3:25 | Teacher | Home → Insights on the lecture (Draft FAQs needs at least 2 student questions that cited it: Aarav's and Diya's). Show the doubt chart. Tap Draft FAQs; on a draft showing "Asked by N students", tap Approve. | "The teacher sees where students got stuck, as a mirror, not a score, and gets FAQs drafted from real doubts." |
| 3:40 | Teacher | Under Echo's answers, tap Edit answer on Aarav's question, add a sentence, save. It shows "Corrected". | "When the teacher corrects an answer, Echo uses that correction for similar questions from anyone in the class." |
| 3:50 | Student A | Open Doubt Wall: the approved FAQ is under "Pinned by your teacher", above the doubts. | "The teacher's answers reach every student, in one place." |

### Lecture script (about a minute)

Speak naturally; the exact words don't matter, but say the named terms clearly.

> "Today we'll do chemical equilibrium. Jab reaction equilibrium pe hota hai, forward aur backward reaction ki speed barabar ho jaati hai. Ab Le Chatelier's principle kehta hai ki agar hum system ko disturb karein, toh equilibrium us change ko kam karne ki direction mein shift hota hai. Example lete hain Haber process ka: nitrogen aur hydrogen milke ammonia banate hain. Agar hum pressure badhate hain, toh equilibrium us side jaata hai jahan gas ke moles kam hain, yaani ammonia ki side. Aur kyunki ye reaction exothermic hai, temperature badhane se equilibrium peeche, reactants ki side, shift hota hai. So remember: Le Chatelier's principle, the system always opposes the change."

## Things the audience might ask to see

- **Builds on:** an answer that also cites an earlier day's class says "This builds on the … class." It needs a published lecture from an earlier day in the same class, so it only works in the backup class (see below).
- **Did you mean:** appears only when a heard phrase sounds equally like two glossary terms; don't promise it live.
- **Checked by your teacher:** after the Edit answer step, Student B can ask a paraphrase of Aarav's question; the answer may carry the "Checked by your teacher" badge.

## If something misbehaves

| Problem | Fallback |
| --- | --- |
| Phone mic won't record, or Echo keeps not hearing | Hold and release the mic twice without speaking: after two unheard tries a "Type your question" box appears. Denying mic permission shows it at once. Every yes/no prompt also has Yes and No buttons. |
| Live recording fails or transcribes badly | Switch both the teacher and Student A to the backup class (below) and continue from 1:45. |
| Network drops on the phone | Keep going: the question shows "We'll send this when you're back online." and sends itself when the connection returns. Say so; it's a feature. |
| Network drops on the laptop while recording | Keep talking. Parts wait in the browser and upload when the connection returns. If a part fails 4 times, "Finish without the last part(s)" appears; tap it and carry on to review. |
| No spoken answer | The answer is always on screen. If the phone lacks a voice for the language, Echo says so under the answer. Check the phone's volume. |
| "Echo couldn't get an answer right now" | Gemini is busy or rate-limited. Wait a few seconds and tap Try again under the message. |

## Pre-demo checklist

- [ ] `https://echo-pi-eight.vercel.app/api/health` returns `"ok": true`, and the status banner shows nothing that needs attention (database, storage, speech-to-text, language model, embeddings, session secret).
- [ ] `DEEPGRAM_API_KEY` and `GEMINI_API_KEY` are set for Vercel production.
- [ ] Gemini isn't rate-limited: in the last 10 minutes, ask one question in the backup class and get an answer. Don't rehearse publishing on the demo teacher account more than a few times: publish, Build glossary and Draft FAQs share a limit of 10 per teacher per hour.
- [ ] Backup class: recorded and published before the demo with the same script, glossary built, Student A and Student B joined. For "builds on", record its first lecture the day before and a second one on demo day.
- [ ] Phone: volume up, silent mode off, microphone permission already granted for the site, screen-lock delay long enough.
- [ ] Phone has a Hindi text-to-speech voice installed (only needed when an answer comes back in Devanagari; Hinglish in Latin script is spoken with the English voice).
- [ ] Laptop: Chrome, microphone permission granted, signed in as the demo teacher, a private window open for Student B.
- [ ] Phone and laptop on working connections, with a hotspot ready.
