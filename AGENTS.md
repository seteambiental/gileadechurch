# Architecture rules
- Use ManualDateInput for event registration date fields; it keeps typed drafts separate from ISO values and validates dates without a calendar.
- Internal data access rules use public.is_church_user() (account with a role or linked to an active member), never just "signed in"; signup is open, so any account could otherwise read everything.
- Keep event participant phone corrections in inscricao-telefone and update both Impacto and Agenda contact fields; message sending must use the corrected number without changing event or payment state.
- Donation declarations (Ação Social) keep donors in acao_social_doadores keyed by unique CPF/CNPJ digits so later donations reuse them; CNPJ data comes from BrasilAPI, CPF from members then manual.

- Look up CNPJ data through the consultar-cnpj function (BrasilAPI, then CNPJá fallback); browsers can fail calling BrasilAPI directly.
- Event confirmation payment labels use the shared payment helper and persisted event settings; free events and absent payment methods must not produce a payment line.
- Deleting an Agenda event deactivates its same-ID Impacto copy through a database trigger; active unified lists filter Impacto by ativo and deletion invalidates their caches to prevent orphan events without deleting history.
