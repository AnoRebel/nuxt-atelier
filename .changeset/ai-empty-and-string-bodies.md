---
"@nuxt-atelier/ai": patch
---

When the model answers with nothing, AI assist now reports "The AI provider gave no answer. Try again." It used to show an empty suggestion, and **Use it** would then empty the field. An assistant proposal whose body the model sent as a JSON string is now read as the object it contains; one whose body isn't an object is dropped instead of being sent.
