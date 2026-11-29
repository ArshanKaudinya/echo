-- Answers saved before uncited replies became a fixed message still hold model text; give them the same fixed message.
UPDATE "questions" AS q
SET "answer" = CASE u."answer_language"
  WHEN 'hinglish' THEN 'Yeh is lecture mein nahi hai. Tum apni class se bina naam bataye pooch sakte ho.'
  WHEN 'hi' THEN 'यह इस लेक्चर में नहीं है। तुम अपनी क्लास से बिना नाम बताए पूछ सकते हो।'
  ELSE 'This isn''t in this lecture. You can ask your class about it without your name.'
END
FROM "users" AS u
WHERE u."id" = q."student_id" AND q."cited_line_id" IS NULL AND q."answer" IS NOT NULL;
