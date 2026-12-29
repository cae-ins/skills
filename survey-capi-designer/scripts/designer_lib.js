/* designer_lib.js : ecriture dans Survey Solutions Designer par ses commandes internes (POST /api/command).
   A charger dans une page Designer ouverte (https://designer.mysurvey.solutions/q/details/<id>...), de preference par
   fetch depuis scripts/serveur_local.py puis (0,eval)(texte) ; a defaut, a coller par l'outil JavaScript du navigateur.
   Definit window.DL et les globales creer, comparer, comparer_categories, verifier, supprimer_section,
   supprimer_categories. Format des elements : references/format_specification.md.
   Si le fichier est trop long pour un appel : coller separement les blocs delimites par
   "//#### PARTIE n" (1 = outils, 2 = creer, 3 = comparer/verifier/nettoyage), dans l'ordre. Chaque bloc est autonome
   une fois la partie 1 chargee. L'etat est perdu a chaque rechargement de page : recharger apres navigation.
   Commandes internes non documentees par l'editeur, relevees le 21/12/2026 : elles peuvent changer d'une version a
   l'autre. Essayer d'abord sur une section temporaire. */

//#### PARTIE 1 : outils
(function () {
  const W = window, DL = (W.DL = W.DL || {});
  const AMP = String.fromCharCode(38);
  DL.tok = () => { const c = decodeURIComponent(document.cookie).split(';').map(s => s.trim()).find(s => s.startsWith('CSRF-TOKEN-D=')); return c ? c.slice(13) : ''; };
  DL.cmd = async (type, p) => {
    const r = await fetch('/api/command', { method: 'POST', headers: { 'Content-Type': 'application/json', Accept: 'application/json', 'X-CSRF-TOKEN': DL.tok() }, body: JSON.stringify({ type, command: JSON.stringify(p) }) });
    if (r.status !== 200) { let t = ''; try { t = await r.text(); } catch (e) {} throw new Error(type + ' HTTP ' + r.status + ' ' + t.replace(/\s+/g, ' ').slice(0, 160)); }
    return true;
  };
  DL.api = async (u) => { const r = await fetch(u, { headers: { Accept: 'application/json' } }); if (r.status !== 200) throw new Error('GET ' + u.split('?')[0] + ' ' + r.status); return r.json(); };
  DL.safe = (s) => String(s == null ? '' : s).replace(/=/g, '≡').replace(/&/g, '∧');
  const h32 = (s, seed) => { let h = seed >>> 0; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; h ^= h >>> 13; } return h >>> 0; };
  DL.rid = (q, e) => [2166136261, 0x9e3779b1, 0x85ebca6b, 0xc2b2ae35].map(sd => h32(q + '|' + e, sd).toString(16).padStart(8, '0')).join('');
  DL.norm = (id) => (id == null ? null : String(id).replace(/-/g, '').toLowerCase());
  DL.pmap = async (arr, n, fn) => { const out = new Array(arr.length); let i = 0; await Promise.all(Array.from({ length: n }, async () => { while (i < arr.length) { const k = i++; out[k] = await fn(arr[k], k); } })); return out; };
  // contexte : arbre complet du questionnaire
  DL.ctx = async (qid) => {
    const g = await DL.api('/api/questionnaire/get/' + qid);
    const c = { byId: new Map(), byVar: new Map(), cats: new Map(), chapters: [], cover: null };
    (g.categories || []).forEach(x => c.cats.set(x.name, DL.norm(x.categoriesId)));
    const walk = (it, parent, idx) => {
      const id = DL.norm(it.itemId);
      const o = { id, itemType: it.itemType, title: it.itemType === 'StaticText' ? it.text : it.title, variable: it.variable || it.variableName || '', type: it.type, isRoster: !!it.isRoster, parent, index: idx, children: [] };
      c.byId.set(id, o); if (o.variable) c.byVar.set(o.variable, id);
      (it.items || []).forEach((x, i) => { o.children.push(DL.norm(x.itemId)); walk(x, id, i); });
    };
    for (const ch of g.chapters) {
      const cid = DL.norm(ch.itemId); const d = await DL.api('/api/questionnaire/chapter/' + qid + '?chapterId=' + cid);
      const root = d.chapter || d; root.itemType = 'Group'; root.itemId = cid; if (ch.isCover) { root.isCover = true; c.cover = cid; }
      c.chapters.push(cid); walk(root, null, c.chapters.length - 1);
    }
    return c;
  };
  DL.TYPES = {
    texte: ['Text', 'UpdateTextQuestion'], numerique_entier: ['Numeric', 'UpdateNumericQuestion'], numerique_decimal: ['Numeric', 'UpdateNumericQuestion'],
    choix_unique: ['SingleOption', 'UpdateSingleOptionQuestion'], choix_multiple: ['MultyOption', 'UpdateMultiOptionQuestion'], liste: ['TextList', 'UpdateTextListQuestion'],
    date: ['DateTime', 'UpdateDateTimeQuestion'], horodatage: ['DateTime', 'UpdateDateTimeQuestion'], gps: ['GpsCoordinates', 'UpdateGpsCoordinatesQuestion']
  };
  DL.VARTYPES = { entier: 'LongInteger', decimal: 'Double', booleen: 'Boolean', texte: 'String', date: 'DateTime' };
  // etiquette de variable : OBLIGATOIRE pour une question de la couverture (WB0309). Non portee par la specification :
  // derivee du libelle (apres le tiret long du code papier, 80 caracteres au plus). Absente pour les autres questions.
  DL.etiquette = (e) => { if (e.identification !== true) return null; const t = String(e.texte || ''); const i = t.indexOf('—'); return (i >= 0 ? t.slice(i + 1) : t).trim().replace(/\s*[:：]\s*$/, '').slice(0, 80); };
  DL.sev = (n) => (n === 'avertissement' ? 'Warning' : 'Error');
  DL.vals = (e) => (e.validations || []).map(v => ({ expression: v.expression, message: v.message, severity: DL.sev(v.niveau) }));
  DL.opts = (arr) => (arr || []).map(o => ({ value: o.code, title: o.libelle }));
})();

//#### PARTIE 2 : creer
(function () {
  const DL = window.DL;
  DL.grp = (q, id, parent, o) => Object.assign({ questionnaireId: q, groupId: id, title: '', condition: '', hideIfDisabled: false, isRoster: false, rosterSizeQuestionId: null, rosterSizeSource: 'Question', rosterFixedTitles: null, rosterTitleQuestionId: null, parentGroupId: parent, variableName: null }, o || {});
  DL.qpayload = (q, id, e, c) => {
    const [t] = DL.TYPES[e.type] || []; if (!t) throw new Error('type inconnu ' + e.type);
    const p = {
      questionnaireId: q, questionId: id, type: t, mask: (t === 'Text' && e.masque) ? e.masque : null, validationConditions: DL.vals(e), isPreFilled: e.identification === true, scope: 'Interviewer',
      commonQuestionParameters: { title: e.texte, variableName: e.var, variableLabel: DL.etiquette(e), enablementCondition: e.enablement || '', hideIfDisabled: !!e.masquer_si_desactive, instructions: e.instruction || null, hideInstructions: false, optionsFilterExpression: e.filtre_options || null, geometryType: null, geometryInputMode: null, geometryOverlapDetection: null, isCritical: false }
    };
    let catId = null;
    if (e.categorie) { catId = c.cats.get(e.categorie); if (!catId) throw new Error('categorie absente ' + e.categorie); }
    const combo = e.affichage === 'liste_deroulante';
    if (t === 'Numeric') { p.isInteger = e.type !== 'numerique_decimal'; p.countOfDecimalPlaces = null; p.maxValue = null; p.useFormatting = false; p.isNonNegative = false; p.options = DL.opts(e.valeurs_speciales); }
    else if (t === 'SingleOption') { Object.assign(p, { areAnswersOrdered: false, maxAllowedAnswers: null, linkedToEntityId: null, categoriesId: catId, linkedFilterExpression: null, isFilteredCombobox: combo, cascadeFromQuestionId: null, showAsListThreshold: null, showAsList: false, options: catId ? null : DL.opts(e.options) }); }
    else if (t === 'MultyOption') { Object.assign(p, { areAnswersOrdered: e.affichage === 'ordonne', maxAllowedAnswers: e.max || null, linkedToEntityId: null, linkedFilterExpression: null, yesNoView: false, isFilteredCombobox: combo, categoriesId: catId, options: catId ? null : DL.opts(e.options) }); }
    else if (t === 'TextList') p.maxAnswerCount = e.max || null;
    else if (t === 'DateTime') { p.isTimestamp = e.type === 'horodatage'; p.defaultDate = null; }
    return p;
  };
  // Envoi d'une categorie. Creation : identifiant NEUF (aleatoire) : reutiliser un identifiant deja supprime AJOUTE des lignes
  // a l'ancien contenu (constate). Remplacement : comme l'interface, oldCategoriesId = identifiant actuel et
  // categoriesId = identifiant neuf ; les questions doivent ensuite etre rejouees (creer) pour pointer vers l'identifiant neuf.
  DL.newid = () => Array.from({ length: 32 }, () => Math.floor(Math.random() * 16).toString(16)).join('');
  DL.upload_categories = async (q, cat, ancien) => {
    const id = DL.newid();
    const tsv = 'value\ttitle\n' + cat.options.map(o => o.code + '\t' + String(o.libelle).replace(/[\t\r\n]+/g, ' ')).join('\n') + '\n';
    const fd = new FormData(); fd.append('file', new Blob([tsv], { type: 'text/plain' }), cat.nom + '.tsv');
    fd.append('command', JSON.stringify({ questionnaireId: q, categoriesId: id, name: cat.nom, oldCategoriesId: ancien || id }));
    const r = await fetch('/api/command/categories', { method: 'POST', headers: { Accept: 'application/json', 'X-CSRF-TOKEN': DL.tok() }, body: fd });
    const t = await r.text(); if (r.status !== 200) throw new Error('categories ' + cat.nom + ' HTTP ' + r.status + ' ' + t.slice(0, 120));
    return id;
  };
  // contenu d'une categorie : liste [[code, libelle], ...] lue par l'export TSV (lecture seule, aucun fichier telecharge)
  DL.lire_categorie = async (q, id) => {
    const r = await fetch('/questionnaire/ExportOptions/' + q + '?type=tsv' + String.fromCharCode(38) + 'isCategory=true' + String.fromCharCode(38) + 'entityId=' + id);
    if (r.status !== 200) throw new Error('export categorie ' + r.status);
    const t = (await r.text()).replace(/^\uFEFF/, '');
    return t.split(/\r?\n/).filter(l => l.length).map(l => l.split('\t')).filter(a => a[0] !== 'value' && a[0] !== 'Value').map(a => [Number(a[0]), a[1]]);
  };
  DL.cat_ecart = async (q, id, cat) => {
    const got = await DL.lire_categorie(q, id), want = cat.options.map(o => [Number(o.code), o.libelle]);
    return JSON.stringify(got) === JSON.stringify(want) ? '' : 'obtenu ' + got.length + ' lignes, attendu ' + want.length;
  };
  DL.creer_un = async (q, e, c) => {
    const id = DL.rid(q, e.id), ex = c.byId.get(id);
    // question d'identification : placee dans la couverture (Cover), quel que soit le parent de la specification
    const ident = e.kind === 'question' && e.identification === true;
    if (ident && !c.cover) throw new Error('couverture introuvable');
    const par = ident ? c.cover : (e.parent ? DL.rid(q, e.parent) : null);
    if (e.parent && !ident && !c.byId.has(par)) throw new Error('parent absent ' + e.parent);
    const reg = (type) => { c.byId.set(id, { id, itemType: type, parent: par, variable: e.var || '', children: [] }); if (e.var) c.byVar.set(e.var, id); };
    switch (e.kind) {
      case 'section':
        if (!ex) await DL.cmd('AddGroup', DL.grp(q, id, null, { title: e.titre }));
        else await DL.cmd('UpdateGroup', DL.grp(q, id, null, { title: e.titre }));
        reg('Group'); break;
      case 'sous_section': {
        const o = { title: e.titre, condition: e.enablement || '', hideIfDisabled: !!e.masquer_si_desactive };
        if (!ex) await DL.cmd('AddGroup', DL.grp(q, id, par, { title: e.titre }));
        await DL.cmd('UpdateGroup', DL.grp(q, id, par, o)); reg('Group'); break;
      }
      case 'roster': {
        const src = c.byVar.get(e.source_var); if (!src) throw new Error('source absente ' + e.source_var);
        if (!ex) await DL.cmd('AddGroup', DL.grp(q, id, par, { title: e.titre, isRoster: true, rosterSizeSource: 'FixedTitles', fixedRosterTitles: [{ value: 1, title: 'a' }, { value: 2, title: 'b' }] }));
        await DL.cmd('UpdateGroup', { questionnaireId: q, groupId: id, title: e.titre, description: null, condition: e.enablement || '', hideIfDisabled: !!e.masquer_si_desactive, variableName: e.var, displayMode: 'SubSection', isRoster: true, rosterSizeSource: 'Question', rosterSizeQuestionId: src, rosterTitleQuestionId: null });
        reg('Group'); break;
      }
      case 'texte_statique':
        if (!ex) await DL.cmd('AddStaticText', { questionnaireId: q, parentId: par, entityId: id, text: e.texte });
        await DL.cmd('UpdateStaticText', { questionnaireId: q, entityId: id, text: e.texte, attachmentName: null, enablementCondition: e.enablement || '', hideIfDisabled: !!e.masquer_si_desactive, validationConditions: [] });
        reg('StaticText'); break;
      case 'variable':
        if (!ex) await DL.cmd('AddVariable', { questionnaireId: q, entityId: id, parentId: par, variableData: {} });
        await DL.cmd('UpdateVariable', { questionnaireId: q, entityId: id, variableData: { expression: e.expression, name: e.var, type: DL.VARTYPES[e.type_variable] || 'String', label: null, doNotExport: false } });
        reg('Variable'); break;
      case 'question': {
        const p = DL.qpayload(q, id, e, c);
        if (!ex) await DL.cmd('AddDefaultTypeQuestion', { questionnaireId: q, parentGroupId: par, questionId: id });
        else if (ident && ex.parent !== c.cover) {
          const cv = c.byId.get(c.cover); const idx = cv ? cv.children.length : 0;
          await DL.cmd('MoveQuestion', { questionnaireId: q, questionId: id, targetGroupId: c.cover, targetIndex: idx });
          if (cv) cv.children.push(id);
        }
        await DL.cmd(DL.TYPES[e.type][1], p);
        // liste deroulante (isFilteredCombobox) : le serveur ignore "options" dans la mise a jour de la question ;
        // les modalites passent par une commande dediee (sans objet quand on utilise une categorie reutilisable)
        if (e.affichage === 'liste_deroulante' && !e.categorie && e.options) await DL.cmd('UpdateFilteredComboboxOptions', { questionnaireId: q, questionId: id, options: DL.opts(e.options) });
        reg('Question'); break;
      }
      default: throw new Error('kind inconnu ' + e.kind);
    }
  };
  // creer : cree (ou met a jour si l'element existe deja) dans l'ordre. Idempotent grace aux identifiants deterministes.
  window.creer = async (q, elements, categories) => {
    const c = await DL.ctx(q), errs = [], maj = []; let ok = 0; const t0 = Date.now();
    for (const cat of (categories || [])) {
      try {
        if (c.cats.has(cat.nom)) {
          const old = c.cats.get(cat.nom);
          if (await DL.cat_ecart(q, old, cat) === '') continue;           // identique : rien a faire
          c.cats.set(cat.nom, await DL.upload_categories(q, cat, old)); maj.push(cat.nom);   // remplacement
        } else c.cats.set(cat.nom, await DL.upload_categories(q, cat));
        const bad = await DL.cat_ecart(q, c.cats.get(cat.nom), cat); if (bad) errs.push('CAT ' + cat.nom + ' : apres envoi ' + bad);
      } catch (x) { errs.push('CAT ' + cat.nom + ' : ' + x.message); }
    }
    for (const e of elements) {
      try { await DL.creer_un(q, e, c); ok++; } catch (x) { errs.push(e.id + ' : ' + DL.safe(x.message)); }
    }
    return ['ok ' + ok + '/' + elements.length + ' en ' + Math.round((Date.now() - t0) / 1000) + ' s' + (maj.length ? ' ; categories remplacees : ' + maj.join(',') : '')].concat(errs.map(DL.safe));
  };
})();

//#### PARTIE 3 : comparer, verifier, nettoyage
(function () {
  const DL = window.DL;
  const S = (x) => DL.safe(String(x == null ? '' : x).replace(/\s+/g, ' ').slice(0, 70));
  const jv = (a) => JSON.stringify((a || []).map(v => [v.expression || '', v.message || '', v.severity || '']));
  const jo = (a) => JSON.stringify((a || []).map(o => [Number(o.value), o.title]));
  window.comparer = async (q, elements, opt) => {
    const c = await DL.ctx(q), out = [], det = [];
    const spec = new Map(elements.map(e => [e.id, e]));
    // existence, type, parent, libelle
    for (const e of elements) {
      const id = DL.rid(q, e.id), n = c.byId.get(id);
      if (!n) { out.push('ABSENT ' + e.id); continue; }
      const wantT = { section: 'Group', sous_section: 'Group', roster: 'Group', texte_statique: 'StaticText', variable: 'Variable', question: 'Question' }[e.kind];
      if (n.itemType !== wantT) out.push(e.id + ' itemType ' + n.itemType + ' attendu ' + wantT);
      if (e.kind === 'question' && n.type !== DL.TYPES[e.type][0]) out.push(e.id + ' type ' + n.type + ' attendu ' + DL.TYPES[e.type][0]);
      if (e.kind === 'roster' && !n.isRoster) out.push(e.id + ' devrait etre un roster');
      if (e.kind === 'sous_section' && n.isRoster) out.push(e.id + ' ne devrait pas etre un roster');
      const wantP = (e.kind === 'question' && e.identification === true) ? c.cover : (e.parent ? DL.rid(q, e.parent) : null);
      if ((n.parent || null) !== wantP) out.push(e.id + ' parent ' + S((c.byId.get(n.parent) || {}).variable || (c.byId.get(n.parent) || {}).title || n.parent) + ' attendu ' + e.parent);
      const wantTitle = e.kind === 'question' || e.kind === 'texte_statique' ? e.texte : (e.kind === 'variable' ? undefined : e.titre);
      if (wantTitle !== undefined && n.title !== wantTitle) out.push(e.id + ' libelle ' + S(n.title) + ' ≠ ' + S(wantTitle));
      if (e.var && n.variable !== e.var) out.push(e.id + ' variable ' + S(n.variable) + ' ≠ ' + e.var);
      det.push(e);
    }
    // ordre relatif des freres
    const byPar = new Map(); for (const e of elements) { const k = (e.kind === 'question' && e.identification === true) ? '#cover' : (e.parent || '#racine'); if (!byPar.has(k)) byPar.set(k, []); byPar.get(k).push(e.id); }
    for (const [k, ids] of byPar) {
      if (k === '#racine') continue;
      const p = c.byId.get(k === '#cover' ? c.cover : DL.rid(q, k)); if (!p) continue;
      const got = p.children.map(cid => { const e = elements.find(x => DL.rid(q, x.id) === cid); return e ? e.id : null; }).filter(Boolean);
      const exp = ids.filter(i => c.byId.has(DL.rid(q, i)));
      if (JSON.stringify(got) !== JSON.stringify(exp)) out.push('ORDRE sous ' + k + ' : obtenu ' + got.slice(0, 6).join(',') + (got.length > 6 ? '...' : '') + ' attendu ' + exp.slice(0, 6).join(',') + (exp.length > 6 ? '...' : ''));
    }
    // details
    await DL.pmap(det, 6, async (e) => {
      const id = DL.rid(q, e.id); const d = (m) => out.push(e.id + ' ' + m);
      try {
        if (e.kind === 'question') {
          const r = await DL.api('/api/questionnaire/editQuestion/' + q + '?questionId=' + id);
          if ((r.enablementCondition || '') !== (e.enablement || '')) d('enablement ' + S(r.enablementCondition) + ' ≠ ' + S(e.enablement));
          if (!!r.hideIfDisabled !== !!e.masquer_si_desactive) d('masquer_si_desactive ' + r.hideIfDisabled);
          if ((r.instructions || '') !== (e.instruction || '')) d('instruction ' + S(r.instructions) + ' ≠ ' + S(e.instruction));
          if ((r.optionsFilterExpression || '') !== (e.filtre_options || '')) d('filtre_options ' + S(r.optionsFilterExpression));
          const vw = DL.vals(e); if (jv(r.validationConditions) !== jv(vw)) d('validations ' + S(jv(r.validationConditions)) + ' ≠ ' + S(jv(vw)));
          if (e.type === 'choix_unique' || e.type === 'choix_multiple') {
            if (e.categorie) { const cid = c.cats.get(e.categorie); if (DL.norm(r.categoriesId) !== cid) d('categorie ' + S(r.categoriesId) + ' attendu ' + e.categorie); }
            else if (jo(r.options) !== jo(DL.opts(e.options))) d('options ' + S(jo(r.options)) + ' ≠ ' + S(jo(DL.opts(e.options))));
            const combo = e.affichage === 'liste_deroulante'; if (!!r.isFilteredCombobox !== combo) d('affichage liste_deroulante=' + r.isFilteredCombobox);
            if (e.type === 'choix_multiple') { if ((r.maxAllowedAnswers || null) !== (e.max || null)) d('max ' + r.maxAllowedAnswers + ' ≠ ' + e.max); if (!!r.areAnswersOrdered !== (e.affichage === 'ordonne')) d('ordonne ' + r.areAnswersOrdered); }
          }
          if (e.type === 'numerique_entier' || e.type === 'numerique_decimal') {
            if (!!r.isInteger !== (e.type === 'numerique_entier')) d('entier ' + r.isInteger);
            if (jo(r.options) !== jo(DL.opts(e.valeurs_speciales))) d('valeurs_speciales ' + S(jo(r.options)) + ' ≠ ' + S(jo(DL.opts(e.valeurs_speciales))));
          }
          if (!!r.isPreFilled !== (e.identification === true)) d('identification ' + r.isPreFilled);
          if ((r.variableLabel || '') !== (DL.etiquette(e) || '')) d('etiquette ' + S(r.variableLabel) + ' ≠ ' + S(DL.etiquette(e)));
          if (e.type === 'texte' && (r.mask || '') !== (e.masque || '')) d('masque ' + S(r.mask) + ' ≠ ' + S(e.masque));
          if (e.type === 'liste' && (r.maxAnswerCount || null) !== (e.max || null)) d('max ' + r.maxAnswerCount + ' ≠ ' + e.max);
          if (e.type === 'horodatage' && !r.isTimestamp) d('devrait etre horodatage');
          if (e.type === 'date' && r.isTimestamp) d('ne devrait pas etre horodatage');
        } else if (e.kind === 'texte_statique') {
          const r = await DL.api('/api/questionnaire/editStaticText/' + q + '?staticTextId=' + id);
          if ((r.enablementCondition || '') !== (e.enablement || '')) d('enablement ' + S(r.enablementCondition) + ' ≠ ' + S(e.enablement));
          if (!!r.hideIfDisabled !== !!e.masquer_si_desactive) d('masquer_si_desactive ' + r.hideIfDisabled);
        } else if (e.kind === 'variable') {
          const r = await DL.api('/api/questionnaire/editVariable/' + q + '?variableId=' + id);
          if ((r.expression || '') !== (e.expression || '')) d('expression ' + S(r.expression) + ' ≠ ' + S(e.expression));
          if (r.variable !== e.var && r.name !== e.var) d('variable ' + S(r.variable || r.name));
        } else if (e.kind === 'sous_section' || e.kind === 'section') {
          const r = (await DL.api('/api/questionnaire/editGroup/' + q + '?groupId=' + id)).group;
          if ((r.enablementCondition || '') !== (e.enablement || '')) d('enablement ' + S(r.enablementCondition) + ' ≠ ' + S(e.enablement));
          if (!!r.hideIfDisabled !== !!e.masquer_si_desactive) d('masquer_si_desactive ' + r.hideIfDisabled);
        } else if (e.kind === 'roster') {
          const r = await DL.api('/api/questionnaire/editRoster/' + q + '?rosterId=' + id);
          if ((r.enablementCondition || '') !== (e.enablement || '')) d('enablement ' + S(r.enablementCondition) + ' ≠ ' + S(e.enablement));
          if (!!r.hideIfDisabled !== !!e.masquer_si_desactive) d('masquer_si_desactive ' + r.hideIfDisabled);
          const src = c.byVar.get(e.source_var); if (r.type !== 'List' || DL.norm(r.rosterSizeListQuestionId) !== src) d('source ' + r.type + ' ' + S(r.rosterSizeListQuestionId) + ' attendu liste ' + e.source_var);
          if (r.variableName !== e.var) d('variable ' + S(r.variableName));
        }
      } catch (x) { d('LECTURE ' + S(x.message)); }
    });
    return [out.length ? out.length + ' ecart(s) sur ' + elements.length + ' elements' : 'aucun ecart sur ' + elements.length + ' elements'].concat(out.map(DL.safe));
  };
  // comparer_categories : contenu de chaque categorie (codes et libelles, ordre) contre la specification ; renvoie les ecarts
  window.comparer_categories = async (q, cats) => {
    const c = await DL.ctx(q), out = [];
    for (const cat of cats) {
      const id = c.cats.get(cat.nom); if (!id) { out.push('ABSENTE ' + cat.nom); continue; }
      try { const bad = await DL.cat_ecart(q, id, cat); if (bad) out.push(cat.nom + ' ' + bad); } catch (x) { out.push(cat.nom + ' LECTURE ' + x.message); }
    }
    const spec = new Set(cats.map(x => x.nom)); const extra = [...c.cats.keys()].filter(n => !spec.has(n));
    return [(out.length ? out.length + ' ecart(s)' : 'aucun ecart') + ' sur ' + cats.length + ' categories ; categories hors specification : ' + (extra.join(',') || 'aucune')].concat(out.map(DL.safe));
  };
  window.verifier = async (q) => {
    const v = await DL.api('/api/questionnaire/verify/' + q);
    const f = (e) => DL.safe(e.code + ' ' + e.message.replace(/\s+/g, ' ').slice(0, 80) + ' [' + e.errors.flatMap(x => x.references.map(r => r.variable || r.title)).slice(0, 6).join(',') + (e.errors.length > 6 ? ',+' + e.errors.length : '') + ']');
    return ['erreurs ' + v.errors.length + ', avertissements ' + v.warnings.length].concat(v.errors.map(e => 'E ' + f(e)), v.warnings.map(e => 'W ' + f(e)));
  };
  // nettoyage : supprime une section (ou tout element) par id de specification ou par identifiant Designer
  window.supprimer_section = async (q, specId, estDesignerId) => {
    const id = estDesignerId ? DL.norm(specId) : DL.rid(q, specId);
    await DL.cmd('DeleteGroup', { questionnaireId: q, groupId: id }); return 'supprime ' + specId;
  };
  window.supprimer_categories = async (q, nom) => {
    const c = await DL.ctx(q), id = c.cats.get(nom); if (!id) return 'absente ' + nom;
    await DL.cmd('DeleteCategories', { questionnaireId: q, categoriesId: id }); return 'supprimee ' + nom;
  };
})();
