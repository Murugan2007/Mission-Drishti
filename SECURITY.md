# Mission Drishti security model

Mission Drishti treats disaster imagery, filenames, uploaded fields and model output as untrusted input.

## Threats and controls

- **Data tampering:** Supabase RLS keeps audit and agent tables append-only for browsers, and keep audit entries append-only.
- **Unauthorised access:** Google sign-in and role claims separate commander, analyst, field and viewer capabilities. The UI is not the security boundary; rules enforce access server-side.
- **Key leakage:** Gemini credentials belong only in Cloud Functions or Secret Manager. The browser uses no Gemini secret.
- **Prompt injection:** Uploaded text and image annotations are passed as untrusted evidence. Agents can only call allowlisted tools, and their responses are schema-validated before display.
- **Unsafe deployment:** Recommendations remain pending until a commander explicitly accepts them. Every recommendation and operator decision is written to the audit trail.
- **Sensitive imagery:** The demo stores boxes and counts rather than faces or number plates. Logs exclude personal data.

Use App Check, request size limits, per-user function rate limits, strict CORS allow-lists and emulator tests before production deployment.
