# Architecture rules
- Use ManualDateInput for event registration date fields; it keeps typed drafts separate from ISO values and validates dates without a calendar.
- Internal data access rules use public.is_church_user() (account with a role or linked to an active member), never just "signed in"; signup is open, so any account could otherwise read everything.
- Keep event participant phone corrections in inscricao-telefone and update both Impacto and Agenda contact fields; message sending must use the corrected number without changing event or payment state.
- Donation declarations (Ação Social) keep donors in acao_social_doadores keyed by unique CPF/CNPJ digits so later donations reuse them; CNPJ data comes from BrasilAPI, CPF from members then manual.

- Look up CNPJ data through the consultar-cnpj function (BrasilAPI, then CNPJá fallback); browsers can fail calling BrasilAPI directly.
- Event confirmation payment labels use the shared payment helper and persisted event settings; free events and absent payment methods must not produce a payment line.
- Deleting an Agenda event deactivates its same-ID Impacto copy through a database trigger; active unified lists filter Impacto by ativo and deletion invalidates their caches to prevent orphan events without deleting history.
- Event schedules currently target all non-cancelled registrations of the base event; disable new scheduling for selected, filtered or alternate-origin recipients so those controls cannot silently broaden a send.
- Preserve an immutable original schedule ID in send logs through a trigger; only logs without that identity qualify as legacy emergency history after a schedule is deleted.
- Format scheduled timestamps through datetime-igreja in both editors and summaries so device time zones never change the displayed church time.
- When embedding a member's own Casa Refúgio, use casas_refugio!members_casa_refugio_id_fkey because several other member foreign keys make the unqualified relationship ambiguous.
- Create an Ação Social family and its new general member records only through cadastrar_familia_acao_social_com_membros; keep its permission check, transaction-level serialization and member_id links so concurrent submissions cannot duplicate people, existing members stay linked and new children receive their responsible link.
