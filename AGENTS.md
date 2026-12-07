<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.
<!-- LOVABLE:END -->

Public Bijenkenner chat and voice both use the same ElevenLabs agent client-side (chat in textOnly mode with dynamicVariables kanaal), so prompt, model and knowledge base live in one place.
- Alle teamleden (editor) hebben volledige rechten in alle modules; geen admin-only acties in de app.
- Backlinks use authenticated DataForSEO server functions with strict task-status checking and a ten-minute query cache; this prevents misleading empty results and repeat paid requests.
- Keep rolling month windows and publication-date campaign selection in the browser-safe campaign-planning module, shared with authenticated week generation; this prevents year-boundary and theme mismatches.
- Week generation uses the AI Gateway SDK with the existing model and drains the response stream before validating and saving; this avoids incomplete proposals and unnecessary calls for filled slots.
- Review photo selection shares one picker in cards and editing dialogs; authenticated search filters metadata within the post organization and returns at most six signed images, avoiding full-library downloads and AI analysis.
- Keep the Happybeez writing voice and its style examples in the browser-safe happybeez-voice module, shared by week proposals, Content Studio, ideas and campaign planning, so every generated post uses the same Jozef-style voice.
- Keep editorial structure and publication-date season rules in the browser-safe editorial-guidance module, shared by every post generator, so no channel invents off-season maintenance or drifts away from its assigned topic.
