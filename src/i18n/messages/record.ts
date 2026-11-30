import type { Catalog } from "../catalog";

/** Zero-based positions as the teacher counts parts, e.g. [1, 3, 4] → "2, 4 and 5". */
function listOfParts(positions: readonly number[], and: string): string {
  const numbers = positions.map((position) => String(position + 1));
  return numbers.length < 2 ? numbers.join("") : `${numbers.slice(0, -1).join(", ")} ${and} ${numbers.at(-1)}`;
}

const en = {
  pageTitle: (className: string) => `Record · ${className}`,
  title: "Record a lecture",
  forClass: (classLabel: string) => `For ${classLabel}. Students only see it after you share it.`,
  keyNotSetTitle: "Speech-to-text key not set",
  keyNotSetBody: "Echo still saves your recording, but each part's transcript says “key not set” until the server has a speech-to-text key.",
  topic: "Topic",
  topicPlaceholder: "e.g. How animals get energy from food",
  topicMissing: "Add a topic before you start recording.",
  startRecording: "Start recording",
  stopRecording: "Stop recording",
  hintIdle: "Tap to start. Keep your phone or laptop near you while you teach.",
  hintRecording: "Recording… tap to stop",
  hintQuiet: "Move the phone closer",
  hintProcessing: "Making the transcript…",
  hintReview: "Check the transcript below before sharing.",
  hintDone: "Tap to record a new lecture.",
  partsSending: (count: number) => `${count} ${count === 1 ? "part" : "parts"} still sending`,
  finishWithoutMissing: "Finish without the last part(s)",
  tryAgain: "Try again",
  browserCantRecord: "This browser can't record audio. Open Echo in an up-to-date Chrome or Safari, over https.",
  microphoneBlocked:
    "Echo needs your microphone to record. Allow microphone access for this site in your browser settings, then tap Start recording again.",
  microphoneMissing: "No microphone was found on this device.",
  microphoneFailed: "Couldn't start the microphone. Close other apps using it and try again.",
  recorderUnsupported: "This browser couldn't start recording. Try an up-to-date Chrome or Safari.",
  interruptedByMicrophone:
    "Recording stopped by itself because the microphone stopped, perhaps because another app took it. Everything recorded until then is kept.",
  interruptedByRecorder:
    "Recording stopped by itself because the recorder hit a problem. Everything recorded until then is kept.",
  markMoment: "Mark moment",
  momentMarked: "Moment marked",
  momentNotMarked: "Couldn't mark that moment.",
  uploadsPaused:
    "Uploads paused because you were signed out. Echo accounts live only in this browser's session, so signing in again starts a new account that can't open this lecture. Every recorded part is still saved on this device.",
  liveTranscript: "Live transcript",
  reviewTitle: "Check the transcript, then share",
  reviewBody: (classLabel: string) =>
    `Nothing has been sent to students yet. Once you share, ${classLabel} can replay it, read the transcript and ask doubts.`,
  emptyBody: "None of this recording reached Echo, so there's nothing to share. Discard it and record again.",
  partsReceived: (received: number, recorded: number) =>
    `${received} of ${recorded} ${recorded === 1 ? "part" : "parts"} received`,
  partsMissing: (positions: readonly number[], recorded: number) =>
    positions.length === 1
      ? `Part ${positions[0]! + 1} of ${recorded} is missing`
      : `Parts ${listOfParts(positions, "and")} of ${recorded} are missing`,
  partsUncaptioned: (count: number) => (count === 1 ? "1 part has no captions" : `${count} parts have no captions`),
  partsSilent: (count: number) => (count === 1 ? "1 part had no speech" : `${count} parts had no speech`),
  partsRefused: (count: number, reason: string) =>
    `${count === 1 ? "1 part wasn't" : `${count} parts weren't`} accepted: ${reason} ${count === 1 ? "It's" : "They're"} still saved on this device.`,
  retryRefused: "Retry unsent parts",
  leaveOutRefused: "Leave them out",
  leaveOutTitle: (count: number) => (count === 1 ? "Leave out the unsent part?" : `Leave out ${count} unsent parts?`),
  leaveOutBody: "They'll be deleted from this device and the lecture goes on without them. This can't be undone.",
  leaveOutConfirm: "Leave them out",
  leaveOutCancel: "Keep them",
  retryCaptions: "Retry captions",
  shareWith: (className: string) => `Share with ${className}`,
  shareGapsTitle: "Share with gaps?",
  shareGapsConsequence:
    "Students get everything else. They can play a part without captions, but can't read it or ask doubts about it.",
  shareGapsDeletesRefused: "The unsent parts will be deleted from this device.",
  shareGapsConfirm: "Share with gaps",
  shareGapsCancel: "Keep checking",
  saveDraft: "Save as draft",
  discard: "Discard",
  discardTitle: "Discard this recording?",
  discardBody: "The audio and its transcript will be deleted. Students never saw it. This can't be undone.",
  discardConfirm: "Discard recording",
  discardCancel: "Keep it",
  close: "Close",
  sharedTitle: (className: string) => `Shared with ${className}`,
  sharedBody: "Students can now replay it, read the transcript and ask doubts.",
  draftTitle: "Saved as a draft",
  draftBody: "Only you can see it. Open it from Lectures and share it when you’re ready.",
  viewLecture: "View lecture",
  recordAnother: "Record another",
  sharedToast: (className: string) => `Shared with ${className}.`,
  discardedToast: "Recording discarded.",
  resendSending: (total: number, topic: string) =>
    total === 1
      ? `1 recorded part of “${topic}” wasn't sent. Sending it now…`
      : `${total} recorded parts of “${topic}” weren't sent. Sending them now…`,
  resendSent: (sent: number, topic: string) =>
    sent === 1
      ? `Sent 1 recorded part of “${topic}” that was left over.`
      : `Sent ${sent} recorded parts of “${topic}” that were left over.`,
  resendPartlySent: (sent: number, total: number, topic: string, reason: string) =>
    `Sent ${sent} of ${total} recorded ${total === 1 ? "part" : "parts"} of “${topic}”. The rest weren't accepted: ${reason} They're still saved on this device.`,
  resendOpen: (topic: string) => `Review “${topic}”`,
};

export const recordMessages: Catalog<typeof en> = {
  en,
  hi: {
    pageTitle: (className: string) => `रिकॉर्ड · ${className}`,
    title: "लेक्चर रिकॉर्ड करें",
    forClass: (classLabel: string) => `${classLabel} के लिए। आपके शेयर करने के बाद ही छात्र इसे देख पाएँगे।`,
    keyNotSetTitle: "स्पीच-टू-टेक्स्ट की सेट नहीं है",
    keyNotSetBody:
      "Echo आपकी रिकॉर्डिंग फिर भी सेव करता है, लेकिन जब तक सर्वर पर स्पीच-टू-टेक्स्ट की नहीं है, हर हिस्से के ट्रांसक्रिप्ट में “की सेट नहीं है” लिखा रहेगा।",
    topic: "टॉपिक",
    topicPlaceholder: "जैसे, जानवर भोजन से ऊर्जा कैसे पाते हैं",
    topicMissing: "रिकॉर्डिंग शुरू करने से पहले विषय लिखें।",
    startRecording: "रिकॉर्डिंग शुरू करें",
    stopRecording: "रिकॉर्डिंग रोकें",
    hintIdle: "शुरू करने के लिए टैप करें। पढ़ाते समय फ़ोन या लैपटॉप अपने पास रखें।",
    hintRecording: "रिकॉर्डिंग हो रही है… रोकने के लिए टैप करें",
    hintQuiet: "फ़ोन को पास लाएँ",
    hintProcessing: "ट्रांसक्रिप्ट बन रहा है…",
    hintReview: "शेयर करने से पहले नीचे ट्रांसक्रिप्ट जाँच लें।",
    hintDone: "नया लेक्चर रिकॉर्ड करने के लिए टैप करें।",
    partsSending: (count: number) => count === 1 ? "1 हिस्सा अभी भेजा जा रहा है" : `${count} हिस्से अभी भेजे जा रहे हैं`,
    finishWithoutMissing: "आख़िरी हिस्सों के बिना पूरा करें",
    tryAgain: "फिर से कोशिश करें",
    browserCantRecord: "यह ब्राउज़र ऑडियो रिकॉर्ड नहीं कर सकता। Echo को https पर नए Chrome या Safari में खोलें।",
    microphoneBlocked:
      "रिकॉर्ड करने के लिए Echo को आपके माइक्रोफ़ोन की ज़रूरत है। ब्राउज़र सेटिंग्स में इस साइट के लिए माइक्रोफ़ोन की अनुमति दें, फिर से रिकॉर्डिंग शुरू करें पर टैप करें।",
    microphoneMissing: "इस डिवाइस पर कोई माइक्रोफ़ोन नहीं मिला।",
    microphoneFailed: "माइक्रोफ़ोन शुरू नहीं हो सका। इसे इस्तेमाल कर रहे दूसरे ऐप बंद करके फिर से कोशिश करें।",
    recorderUnsupported: "यह ब्राउज़र रिकॉर्डिंग शुरू नहीं कर सका। नया Chrome या Safari आज़माएँ।",
    interruptedByMicrophone:
      "रिकॉर्डिंग अपने आप रुक गई, क्योंकि माइक्रोफ़ोन बंद हो गया, शायद किसी दूसरे ऐप ने उसे ले लिया। तब तक जो रिकॉर्ड हुआ, वह सेव है।",
    interruptedByRecorder: "रिकॉर्डिंग अपने आप रुक गई, क्योंकि रिकॉर्डर में दिक्कत आई। तब तक जो रिकॉर्ड हुआ, वह सेव है।",
    markMoment: "पल मार्क करें",
    momentMarked: "पल मार्क हो गया",
    momentNotMarked: "यह पल मार्क नहीं हो सका।",
    uploadsPaused:
      "आप साइन आउट हो गए, इसलिए अपलोड रुक गए हैं। Echo अकाउंट सिर्फ़ इसी ब्राउज़र के सेशन में रहता है, इसलिए दोबारा साइन इन करने पर नया अकाउंट बनेगा जो यह लेक्चर नहीं खोल पाएगा। रिकॉर्ड किया हर हिस्सा इस डिवाइस पर अभी भी सेव है।",
    liveTranscript: "लाइव ट्रांसक्रिप्ट",
    reviewTitle: "ट्रांसक्रिप्ट जाँचें, फिर शेयर करें",
    reviewBody: (classLabel: string) =>
      `अभी छात्रों को कुछ नहीं भेजा गया है। शेयर करने के बाद ${classLabel} इसे दोबारा सुन सकेगी, ट्रांसक्रिप्ट पढ़ सकेगी और डाउट पूछ सकेगी।`,
    emptyBody: "इस रिकॉर्डिंग का कोई भी हिस्सा Echo तक नहीं पहुँचा, इसलिए शेयर करने को कुछ नहीं है। इसे हटाकर फिर से रिकॉर्ड करें।",
    partsReceived: (received: number, recorded: number) => `${recorded} में से ${received} हिस्से मिले`,
    partsMissing: (positions: readonly number[], recorded: number) =>
      positions.length === 1
        ? `${recorded} में से हिस्सा ${positions[0]! + 1} नहीं मिला`
        : `${recorded} में से हिस्से ${listOfParts(positions, "और")} नहीं मिले`,
    partsUncaptioned: (count: number) => (count === 1 ? "1 हिस्से का कैप्शन नहीं है" : `${count} हिस्सों के कैप्शन नहीं हैं`),
    partsSilent: (count: number) => (count === 1 ? "1 हिस्से में कोई नहीं बोला" : `${count} हिस्सों में कोई नहीं बोला`),
    partsRefused: (count: number, reason: string) =>
      count === 1
        ? `1 हिस्सा स्वीकार नहीं हुआ: ${reason} यह अभी भी इस डिवाइस पर सेव है।`
        : `${count} हिस्से स्वीकार नहीं हुए: ${reason} ये अभी भी इस डिवाइस पर सेव हैं।`,
    retryRefused: "न भेजे गए हिस्से फिर से भेजें",
    leaveOutRefused: "इन्हें छोड़ दें",
    leaveOutTitle: (count: number) => (count === 1 ? "न भेजा गया हिस्सा छोड़ दें?" : `न भेजे गए ${count} हिस्से छोड़ दें?`),
    leaveOutBody: "ये इस डिवाइस से मिटा दिए जाएँगे और लेक्चर इनके बिना रहेगा। इसे वापस नहीं लाया जा सकता।",
    leaveOutConfirm: "इन्हें छोड़ दें",
    leaveOutCancel: "रहने दें",
    retryCaptions: "कैप्शन फिर से बनाएँ",
    shareWith: (className: string) => `${className} के साथ शेयर करें`,
    shareGapsTitle: "कुछ हिस्सों के बिना शेयर करें?",
    shareGapsConsequence:
      "बाकी सब छात्रों को मिलेगा। बिना कैप्शन वाला हिस्सा वे सुन सकते हैं, पर पढ़ नहीं सकते और उस पर डाउट नहीं पूछ सकते।",
    shareGapsDeletesRefused: "न भेजे गए हिस्से इस डिवाइस से मिटा दिए जाएँगे।",
    shareGapsConfirm: "इनके बिना शेयर करें",
    shareGapsCancel: "अभी जाँचते हैं",
    saveDraft: "ड्राफ़्ट के रूप में सेव करें",
    discard: "हटाएँ",
    discardTitle: "यह रिकॉर्डिंग हटाएँ?",
    discardBody: "ऑडियो और उसका ट्रांसक्रिप्ट मिटा दिया जाएगा। छात्रों ने इसे कभी नहीं देखा। इसे वापस नहीं लाया जा सकता।",
    discardConfirm: "रिकॉर्डिंग हटाएँ",
    discardCancel: "रहने दें",
    close: "बंद करें",
    sharedTitle: (className: string) => `${className} के साथ शेयर किया गया`,
    sharedBody: "अब छात्र इसे दोबारा सुन सकते हैं, ट्रांसक्रिप्ट पढ़ सकते हैं और डाउट पूछ सकते हैं।",
    draftTitle: "ड्राफ़्ट के रूप में सेव किया गया",
    draftBody: "इसे सिर्फ़ आप देख सकते हैं। तैयार होने पर इसे लेक्चर में खोलकर शेयर करें।",
    viewLecture: "लेक्चर देखें",
    recordAnother: "एक और रिकॉर्ड करें",
    sharedToast: (className: string) => `${className} के साथ शेयर किया गया।`,
    discardedToast: "रिकॉर्डिंग हटा दी गई।",
    resendSending: (total: number, topic: string) =>
      `“${topic}” के ${total} रिकॉर्ड किए ${total === 1 ? "हिस्सा" : "हिस्से"} नहीं भेजे गए थे। अभी भेजे जा रहे हैं…`,
    resendSent: (sent: number, topic: string) =>
      `“${topic}” के बचे हुए ${sent} रिकॉर्ड किए ${sent === 1 ? "हिस्सा" : "हिस्से"} भेज दिए गए।`,
    resendPartlySent: (sent: number, total: number, topic: string, reason: string) =>
      `“${topic}” के ${total} में से ${sent} रिकॉर्ड किए हिस्से भेजे गए। बाकी स्वीकार नहीं हुए: ${reason} वे अभी भी इस डिवाइस पर सेव हैं।`,
    resendOpen: (topic: string) => `“${topic}” देखें`,
  },
};
