/* Contrats de cession de l'admin SLP : formulaire prérempli depuis la fiche CRM, aperçu, PDF et Word, liste des contrats.
   Utilise `token` (mot de passe admin) et ARTIST_LABELS, déclarés par admin.html et admin-contacts.html. */
(function(){
const $=i=>document.getElementById('ct-'+i),esc=s=>String(s??'').replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';'),NB='\u00a0';
const CH=[['slp','Inclus'],['org','Client'],['so','Sans objet']];
const STAT={brouillon:['Brouillon','#94a3b8'],envoye:['Envoyé','#2f9bff'],signe:['Signé','#22c55e']};
const LAB=()=>typeof ARTIST_LABELS!=='undefined'?ARTIST_LABELS:{};
// [id, libellé, largeur, type, défaut, options ou exemple]
const F=()=>[
['Spectacle et tarif',[['spectacle','Nom du spectacle','w6 big','list','','Choisir ou écrire un nom'],['ht','Tarif HT (€)','w3 big','num','','3 650'],['tva','TVA (%)','w3 big','num','5,5'],['acompte','Acompte (%)','w3','num','50'],['num','N° de contrat','w3','text','','automatique'],['artiste','Spectacle dans l\'agenda SLP (pour la feuille de route)','w6','sel','',[['','Choisir…'],...Object.entries(LAB()).filter(a=>a[0]!='voice-of-freedom')]],['#sum']]],
['Client',[['type','Type de client','w6','seg','public',[['public','Mairie, collectivité'],['prive','Association, entreprise']]],['client','Nom ou raison sociale','w6','text'],['adresse','Adresse complète','w6','text'],['siret','SIRET','w3','text'],['immat','RCS ou RNA (si concerné)','w3','text'],['rep','Signataire (nom)','w3','text'],['qualite','Qualité','w3','text','','Maire, président…'],['decision','Délibération ou décision du','w6','text','','facultatif'],['licorg','Licence de spectacles','w6','text','','n° et catégorie, ou vide si non soumis']]],
['Date et lieu',[['date','Date','w3','date'],['heure','Heure du spectacle','w3','time'],['lieu_nom','Nom du lieu','w6','text','','Salle des fêtes'],['lieu_adr','Adresse du lieu','w6','text'],['lieu_cp','Code postal','w2','text'],['lieu_ville','Ville','w4','text'],['cadre','Cadre','w3','seg','salle',[['salle','Salle'],['air','Plein air']]],['jauge','Jauge (personnes)','w3','text'],['duree','Durée du spectacle','w3','text','','1 h 45'],['acces','Accès au lieu dès','w3','time'],['balances','Balances à','w3','time'],['demontage','Démontage dès','w3','time'],['artistes','Nombre d\'artistes','w3','text'],['techs','Nombre de techniciens','w3','text']]],
['Qui prend en charge quoi',[['voyages','Voyages et transport du matériel','w6','seg','slp',CH],['hotel','Hébergement','w4','seg','slp',CH],['nhotel','Chambres','w2','text'],['repas','Repas','w4','seg','org',CH],['nrepas','Personnes','w2','text'],['technique','Son et lumière','w6','seg','org',CH],['backline','Backline (instruments, amplis)','w6','seg','so',CH],['~','La SACEM, les autres droits, la taxe CNM et les autres taxes liés à la représentation sont toujours à la charge du client.']]],
['Annulation par le client',[['a1','Plus de 90 jours (%)','w2','num','30'],['a2','90 à 31 jours (%)','w2','num','50'],['a3','30 jours ou moins (%)','w2','num','100'],['#ann']]],
['Signature',[['fait','Fait à','w3','text'],['fdate','Le','w3','date'],['signer','Case SLP','w6','seg','oui',[['oui','Tampon et ma signature'],['non','Tampon seul']]],['~','Avec ta signature, chaque page du PDF et du Word est aussi paraphée pour SLP.'],['#sgn'],['plus','Conditions ajoutées à ce contrat','w6','area','','facultatif']]],
['Licences SLP',[['lic2','Catégorie 2, n°','w3','text','','en cours d\'attribution'],['lic3','Catégorie 3, n°','w3','text','','en cours d\'attribution'],['~','Laisse vide tant que les numéros ne sont pas attribués : le contrat indique « en cours d\'attribution ». Ensuite, une seule saisie sert à tous les contrats.']]]];
const REG=['lic2','lic3'],DEF={};F().forEach(g=>g[1].forEach(f=>{if(!/^[#~]/.test(f[0])&&!REG.includes(f[0]))DEF[f[0]]=f[4]||''}));
// Ni dans le contrat ni dans son formulaire : contacts du jour J (pour la feuille de route), téléphone et email du client (pour la facturation)
Object.assign(DEF,{tel:'',email:'',csur:'',ctel:'',cslp:'',ctslp:'+33 6 31 94 96 53'});
const OBL={spectacle:'spectacle',ht:'tarif',client:'client',adresse:'adresse du client',siret:'SIRET du client',rep:'signataire',qualite:'qualité du signataire',date:'date',heure:'heure',lieu_ville:'lieu',artiste:'spectacle dans l\'agenda'};
let s={...DEF},reg={lic2:'',lic3:''},cur=null,modif=false,regModif=false,fini=null;
async function api(p,o={}){const r=await fetch('/api/admin/crm'+p,{method:o.method||'GET',headers:{Authorization:'Bearer '+token,...(o.body?{'Content-Type':'application/json'}:{})},body:o.body?JSON.stringify(o.body):undefined});const j=await r.json().catch(()=>({}));if(!r.ok)throw Error(j.error||'Erreur '+r.status);return j}
const fr=d=>d?d.split('-').reverse().join('/'):'';
const num=v=>{const n=parseFloat(String(v).replace(/[\s\u00a0\u202f€%]/g,'').replace(',','.'));return isFinite(n)?n:null};
const eur=n=>n.toLocaleString('fr-FR',{minimumFractionDigits:n%1?2:0,maximumFractionDigits:2}).replace(/\u202f/g,NB)+NB+'€';
const pc=v=>String(num(v)??0).replace('.',',')+NB+'%';
const jour=v=>{const[a,m,j]=v.split('-').map(Number);return new Date(a,m-1,j).toLocaleDateString('fr-FR',{weekday:'long',day:'numeric',month:'long',year:'numeric'})};
const hr=v=>v.replace(/^0/,'').replace(':',NB+'h'+NB);
function calc(d){const ht=num(d.ht);if(ht===null)return null;const c=Math.round(ht*100),t=Math.round(c*(num(d.tva)||0)/100),tt=c+t,ac=Math.round(tt*(num(d.acompte)||0)/100);return{ht:c/100,tva:t/100,ttc:tt/100,ac:ac/100,solde:(tt-ac)/100}}
// Champ vide : \u0001libellé\u0002, surligné à l'écran et pointillé dans les fichiers
const V=(v,l)=>v&&String(v).trim()?String(v).trim():'\u0001'+l+'\u0002';
const licence=v=>{v=v.trim();return!v?'en cours d\'attribution':/\d/.test(v)?'n° '+v.replace(/^n°\s*/i,''):v};
function contrat(d){
 const c=calc(d),pub=d.type=='public',B=[],h=t=>B.push({h:t}),p=t=>B.push({p:t}),ul=a=>B.push({ul:a}),t=(w,head,rows)=>B.push({t:{w,head,rows}});
 const ou=[d.lieu_nom,d.lieu_adr,[d.lieu_cp,d.lieu_ville].filter(Boolean).join(' ')].filter(Boolean).join(', ');
 const M=(k,l)=>c?eur(c[k]):V('',l);
 const qui={slp:'Inclus dans le prix',org:'À la charge de l\'Organisateur',so:'Sans objet'};
 B.push({titre:'Contrat de cession du droit d\'exploitation d\'un spectacle'});p('Contrat n° '+V(d.num,'numéro'));
 h('Entre les soussignés');
 t([24,38,38],['','Le Producteur','L\'Organisateur'],[
 ['Raison sociale','**SLP**, SARL au capital de 2 500 € (marque Sound Light Prod)','**'+V(d.client,'client')+'**'],
 ['Siège','173 rue de Courcelles, 75017 Paris',V(d.adresse,'adresse')],
 ['Immatriculation','RCS Paris 130 415 045, SIRET 130 415 045 00017, APE 9001Z',[d.immat,d.siret&&'SIRET '+d.siret].filter(Boolean).join(', ')||V('','SIRET')],
 ['TVA','FR12130415045','Selon son régime'],
 ['Licence de spectacles',reg.lic2.trim()||reg.lic3.trim()?'Catégorie 2 : '+licence(reg.lic2)+' ; catégorie 3 : '+licence(reg.lic3):'Catégories 2 et 3 : '+licence(''),d.licorg||'Non soumis'],
 ['Représenté par','Son gérant',V(d.rep,'signataire')+', '+V(d.qualite,'qualité')+(d.decision?', en vertu de la délibération ou décision du '+d.decision:'')]]);
 p('Ci-après « le Producteur » et « l\'Organisateur ».');
 p('Le Producteur dispose du droit de représentation du spectacle désigné ci-dessous et s\'est assuré le concours des artistes nécessaires. L\'Organisateur dispose du lieu et des autorisations nécessaires pour y accueillir le spectacle et le public.');
 h('Conditions particulières');
 const equipe=[d.artistes&&d.artistes+' artiste'+(num(d.artistes)>1?'s':''),num(d.techs)>0&&d.techs+' technicien'+(num(d.techs)>1?'s':'')].filter(Boolean).join(' et ');
 const R=[['Spectacle','**'+V(d.spectacle,'nom du spectacle')+'**'],['Équipe',equipe],['Durée',d.duree],['Représentation','Une représentation, le '+(d.date?jour(d.date):V('','date'))+' à '+(d.heure?hr(d.heure):V('','heure'))],['Lieu',V(ou,'lieu')+(d.cadre=='air'?' (plein air)':' (salle)')],['Jauge',d.jauge&&d.jauge+' personnes'],['Accès au lieu',d.acces&&'À partir de '+hr(d.acces)],['Balances',d.balances&&'À '+hr(d.balances)],['Démontage',d.demontage&&'À partir de '+hr(d.demontage)]].filter(r=>r[1]);
 t([28,72],null,R);
 t([34,33,33],['Prix de cession HT','TVA '+pc(d.tva),'Prix TTC'],[['**'+M('ht','tarif')+'**',M('tva','TVA'),'**'+M('ttc','total TTC')+'**']]);
 const n=(v,u)=>num(v)>0?` (${v} ${u}${num(v)>1?'s':''})`:'';
 t([50,50],['Frais et charges','Prise en charge'],[['Voyages et transport du matériel',d.voyages,''],['Hébergement',d.hotel,n(d.nhotel,'chambre')],['Repas',d.repas,n(d.nrepas,'personne')],['Sonorisation et éclairage',d.technique,''],['Backline (instruments et amplis)',d.backline,'']].filter(r=>r[1]!='so').map(r=>[r[0]+r[2],qui[r[1]]]).concat([['SACEM, droits d\'auteur, droits voisins et taxes sur le spectacle',qui.org]]));
 h('Article 1 – Objet');p('Le Producteur cède à l\'Organisateur le droit d\'exploiter le spectacle pour la représentation, le lieu et les horaires fixés aux conditions particulières. Tout changement de date, de lieu ou d\'horaire exige l\'accord écrit des deux parties.');
 h('Article 2 – Obligations du Producteur');
 p('**2.1 Spectacle.** Le Producteur fournit le spectacle entièrement monté et en assume la responsabilité artistique. Il fournit les costumes, décors et accessoires nécessaires.');
 p('**2.2 Personnel.** Le Producteur garantit que les artistes et techniciens attachés au spectacle sont régulièrement déclarés et rémunérés, charges sociales comprises. L\'employeur est le Producteur lui-même ou, si le plateau artistique relève d\'une autre structure, celle avec laquelle il a contracté. Il obtient, s\'il y a lieu, les autorisations d\'emploi de mineurs ou d\'artistes étrangers.');
 p('**2.3 Documents.** Le Producteur remet à l\'Organisateur :');
 ul(['la fiche technique du spectacle ;','les visuels et textes nécessaires à la promotion ;','la liste des œuvres interprétées, pour la déclaration à la SACEM.']);
 if(!c||c.ht>=5000)p('Pour tout contrat d\'au moins 5 000 € HT, il lui remet aussi, sur demande, les documents prévus à l\'article D. 8222-5 du Code du travail, dont l\'attestation de vigilance URSSAF.');
 h('Article 3 – Obligations de l\'Organisateur');
 p('**3.1 Lieu.** L\'Organisateur fournit un lieu en ordre de marche, conforme aux règles de sécurité et à la fiche technique, avec une alimentation électrique adaptée. Il obtient toutes les autorisations administratives requises.');
 p('**3.2 Personnel et sécurité.** Il assure l\'accueil du public, la billetterie s\'il y en a une, la sécurité des personnes et le gardiennage du matériel, de l\'arrivée de l\'équipe jusqu\'à son départ. Il fournit, rémunère et déclare le personnel d\'aide au déchargement et au rechargement prévu par la fiche technique.');
 p('**3.3 Accueil de l\'équipe.** Il met à disposition des loges propres, chauffées, fermant à clé et proches de la scène, avec sanitaires et eau. Il prévoit un stationnement gratuit pour les véhicules de l\'équipe.');
 let k=4;if(d.cadre=='air')p(`**3.${k++} Plein air.** Il fournit une scène stable et couverte, protégeant artistes et matériel de la pluie. Il prévoit obligatoirement un lieu de repli en cas d’intempéries empêchant le bon déroulement du spectacle. Le Producteur lui conseille également de souscrire une assurance annulation. L'article 10.2 fixe les conséquences des intempéries.`);
 p(`**3.${k++} Niveau sonore.** Il informe le Producteur, avant la signature, de tout limiteur ou de toute restriction sonore applicable au lieu.`);
 p(`**3.${k} Communication.** Il annonce le spectacle sous le titre exact figurant au contrat, avec les seuls visuels fournis ou validés par le Producteur et les mentions obligatoires transmises.`);
 h('Article 4 – Montage, balances et démontage');p('L\'Organisateur tient le lieu à la disposition du Producteur aux horaires fixés aux conditions particulières ou, à défaut, convenus par écrit. Tout retard d\'accès imputable à l\'Organisateur peut décaler ou raccourcir la représentation, sans réduction du prix.');
 h('Article 5 – Prix et paiement');
 p('**5.1 Prix.** L\'Organisateur verse au Producteur le prix de cession de '+M('ttc','total TTC')+' TTC. Ce prix est forfaitaire et ne dépend pas des recettes. Les frais mis à la charge de l\'Organisateur s\'y ajoutent.');
 p('**5.2 Échéancier.**');const ac=num(d.acompte)||0;
 ul([].concat(ac?['Acompte de '+pc(d.acompte)+', soit '+M('ac','montant')+' TTC, à la signature du contrat'+(pub?', versé à titre d\'avance au sens du Code de la commande publique ;':' ;')]:[],[(ac?'Solde de ':'Totalité, soit ')+M('solde','montant')+' TTC, '+(pub?'sous 30 jours maximum après la représentation.':'au plus tard le jour de la représentation.')]));
 if(pub)p((ac?'L\'acompte est réglé au plus tard 30 jours après réception de sa facture. ':'')+'Le Producteur dépose ses factures sur Chorus Pro, celle '+(ac?'du solde':'du prix')+' dès la représentation effectuée. Les paiements se font par mandat administratif. L\'Organisateur communique au Producteur, à la signature, le numéro d\'engagement et le code service.');
 p('**5.3 Mode de règlement.** Le paiement se fait par virement sur le compte du Producteur, dont le RIB est joint à la facture.');
 p('**5.4 Retard.** Tout retard entraîne de plein droit des intérêts, sans rappel préalable, au taux de la Banque centrale européenne majoré de '+(pub?'8':'10')+' points. Une indemnité forfaitaire de 40 € pour frais de recouvrement est également due.');
 h('Article 6 – Droits et taxes sur les spectacles');
 p('**6.1 Droits d\'auteur et droits voisins.** Tous les droits liés à la représentation, droits d\'auteur (SACEM et, le cas échéant, SACD) comme droits voisins, sont à la charge de l\'Organisateur. Il effectue les déclarations et règle directement les sommes dues.');
 p('**6.2 Taxe sur les spectacles de variétés (CNM).** Lorsque la taxe de 3,5 % est applicable, l\'Organisateur la déclare et la paie. En l\'absence de billetterie, les parties conviennent expressément qu\'il le fait en lieu et place du Producteur, sur la base du prix de cession HT.');
 p('**6.3 Autres taxes.** Toute autre taxe liée à l\'organisation de la représentation est également à la charge de l\'Organisateur.');
 h('Article 7 – Assurances');p('Le Producteur assure sa responsabilité civile professionnelle ainsi que le matériel lui appartenant ou appartenant à son équipe. L\'Organisateur assure sa responsabilité civile, le lieu et les risques liés à l\'accueil du public. Il répond des vols et dégradations subis par le matériel placé sous sa garde. Chaque partie remet son attestation à l\'autre sur demande.');
 h('Article 8 – Images, enregistrement et diffusion');p('Toute captation ou diffusion du spectacle, notamment en direct, en intégralité ou sur les réseaux sociaux, exige l\'accord écrit préalable du Producteur. Sont seuls autorisés les extraits de 3 minutes au plus destinés à l\'information, ainsi que les photos servant à la communication non commerciale de l\'Organisateur.');
 p('Les photos et vidéos fournies par le Producteur servent uniquement à annoncer la représentation. L\'Organisateur ne peut ni les modifier, ni les céder, ni les réutiliser pour un autre événement.');
 p('Le Producteur peut photographier et filmer la représentation pour sa propre promotion. L\'Organisateur informe le public de ces prises de vues.');
 h('Article 9 – Remplacement d\'un artiste');p('Si un artiste est empêché, le Producteur peut le remplacer par un artiste de niveau équivalent, sans modification du prix. Il en informe l\'Organisateur dès que possible.');p('Si aucun remplacement n\'est possible, le Producteur propose un report ou un spectacle équivalent. Si l\'Organisateur refuse, le contrat prend fin et le Producteur rembourse les sommes déjà versées pour la représentation annulée.');
 h('Article 10 – Annulation');
 p('**10.1 Force majeure.** En cas de force majeure au sens de l\'article 1218 du Code civil, le contrat est suspendu ou résolu sans indemnité. Les parties recherchent d\'abord une date de report. À défaut, les acomptes sont restitués.'+(d.cadre=='air'?' L\'interdiction du spectacle par une autorité administrative relève de l\'article 10.2.':''));
 k=2;if(d.cadre=='air'){p(`**10.${k++} Plein air : intempéries et interdiction.** Les intempéries ne sont en aucun cas considérées comme un cas de force majeure. Le Producteur peut interrompre ou refuser la représentation si elles menacent la sécurité des personnes ou du matériel. Si l'équipe est sur place et en état de jouer, le prix reste dû. Si l'Organisateur annule avant l'arrivée de l'équipe, l'article 10.3 s'applique.`);
  p('Si une autorité administrative interdit la représentation (alerte météo ou canicule, par exemple), les parties s\'entendent sur l\'une des deux solutions suivantes :');
  ul(['le maintien du spectacle dans un lieu couvert et adapté, fourni par l\'Organisateur ;','un report dans les 60 jours suivant la date prévue, selon les disponibilités des artistes.']);
  p('En cas de report, les frais engagés pour la date initialement prévue et non récupérables sont facturés à l\'Organisateur, sur justificatifs, en plus du prix de cession.');
  p('À défaut d\'accord, le contrat prend fin. Le Producteur conserve la totalité de l\'acompte versé. Si aucun acompte n\'a été versé, l\'Organisateur verse au Producteur le montant des frais engagés, sur présentation de facture et de justificatifs.');
  p('Les frais engagés comprennent notamment les cachets des artistes et techniciens et les sommes dues par le Producteur à ses partenaires et prestataires. Si l\'acompte ne suffit pas à les couvrir, l\'Organisateur règle la différence sur justificatifs. Sauf report, le total dû ne dépasse pas le prix de cession HT.')}
 const ka=k++,kb=k;p(`**10.${ka} Annulation par l'Organisateur.** Hors force majeure, l'Organisateur verse au Producteur une indemnité calculée sur le prix de cession HT. Les acomptes versés s'imputent sur cette somme.`);
 t([65,35],['Annulation reçue par écrit','Indemnité due'],[['Plus de 90 jours avant la représentation',pc(d.a1)],['De 90 à 31 jours avant',pc(d.a2)],['30 jours avant ou moins',pc(d.a3)]]);
 p('Si les frais engagés par le Producteur, cachets et sommes dues à ses partenaires compris, dépassent cette indemnité, l\'Organisateur règle la différence sur justificatifs, dans la limite du prix de cession HT.');
 p(`**10.${kb} Annulation par le Producteur.** Hors force majeure et hors cas prévu à l'article 9, le Producteur restitue les acomptes. Il rembourse aussi à l'Organisateur les frais engagés pour la représentation, sur justificatifs et dans la limite du prix de cession HT.`);
 h('Article 11 – Manquement');p(`Si une partie manque à une obligation essentielle, l'autre peut résoudre le contrat après une mise en demeure par lettre recommandée restée sans effet pendant 8 jours. Ce délai est réduit à 24 heures, par email, dans les 8 jours précédant la représentation. Les articles 10.${ka} et 10.${kb} s'appliquent à la partie défaillante.`);
 h('Article 12 – Relations avec les artistes');p('Pendant 24 mois après la représentation, l\'Organisateur s\'adresse au Producteur pour toute nouvelle date du spectacle ou de ses artistes. Cette clause ne s\'applique pas aux artistes avec lesquels il justifie avoir travaillé auparavant, ni lorsque les règles de la commande publique imposent une mise en concurrence.');
 h('Article 13 – Respect des personnes et données personnelles');p('Chaque partie prévient et fait cesser tout harcèlement, toute violence sexiste ou sexuelle et toute discrimination pendant l\'accueil du spectacle. Les données personnelles échangées servent uniquement à l\'exécution du contrat et aux obligations légales, conformément au RGPD.');
 h('Article 14 – Litiges');p('Le contrat est soumis au droit français. Les parties recherchent d\'abord une solution amiable pendant 30 jours. À défaut, le litige est porté devant les tribunaux compétents selon la loi, ou devant ceux de Paris si les deux parties sont commerçantes.');
 h('Article 15 – Dispositions finales');p('Le contrat doit être retourné signé dans les 15 jours suivant son envoi. Passé ce délai, le Producteur peut disposer de la date. La fiche technique du spectacle est annexée et fait partie du contrat ; en cas de contradiction, les conditions particulières priment. Toute modification fait l\'objet d\'un avenant signé.');
 if(d.plus.trim()){h('Article 16 – Conditions ajoutées');d.plus.trim().split(/\n+/).forEach(p)}
 B.push({sig:'Fait à '+V(d.fait,'lieu')+', le '+(d.fdate?jour(d.fdate):V('','date'))+', en deux exemplaires originaux ou par signature électronique.'});
 return B}
// Pied de page SLP : à chaque page du PDF et du Word, en bas de l'aperçu
const PIED=['SLP (marque Sound Light Prod), SARL au capital de 2 500 € · 173 rue de Courcelles, 75017 Paris','RCS Paris 130 415 045 · SIRET 130 415 045 00017 · TVA FR12130415045 · +33 6 31 94 96 53 · contact@soundlightprod.fr'];
const SIG=['**Pour le Producteur, SLP**\nLe gérant\n« Lu et approuvé », signature et cachet :','**Pour l\'Organisateur**\n« Lu et approuvé », signature et cachet :'];
const runs=x=>{let b=false;return x.split('**').flatMap(q=>{const r=q?[{b,x:q}]:[];b=!b;return r})};
const web=x=>runs(x).map(r=>{const e=esc(r.x).replace(/\u0001|&#1;/g,'<mark>').replace(/\u0002|&#2;/g,'</mark>').replace(/\n/g,'<br>');return r.b?`<b>${e}</b>`:e}).join('');
const pts=x=>x.replace(/\u0001[^\u0002]*\u0002/g,'………………');
let _logo=null,LOGO_R=.45;
// Logo recadré : la mention claire sous le sigle est illisible sur papier blanc
const logo=()=>_logo??=new Promise((ok,ko)=>{const i=new Image();i.onload=()=>{const c=document.createElement('canvas'),h=Math.round(i.naturalHeight*.815);c.width=420;c.height=Math.round(420*h/i.naturalWidth);LOGO_R=c.height/c.width;c.getContext('2d').drawImage(i,0,0,i.naturalWidth,h,0,0,c.width,c.height);ok(c.toDataURL('image/png'))};i.onerror=()=>{_logo=null;ko(Error('logo introuvable'))};i.src='/slp-logo-complet.png'});
// Tampon SLP (sans signature), posé dans la case du Producteur : aperçu, PDF et Word
const TAMPON='/tampon-slp.png';let _tamp=null,_vis='',_visK='';
const tampon=()=>_tamp??=fetch(TAMPON).then(r=>{if(!r.ok)throw 0;return r.blob()}).then(b=>new Promise((ok,ko)=>{const f=new FileReader();f.onload=()=>ok(f.result);f.onerror=ko;f.readAsDataURL(b)})).catch(()=>{_tamp=null;throw Error('tampon introuvable')});
const image=u=>new Promise((ok,ko)=>{const i=new Image();i.onload=()=>ok(i);i.onerror=()=>ko(Error('image illisible'));i.src=u});
// Case SLP : tampon seul, ou tampon et signature si le contrat le demande. Renvoie { url, r } (r = hauteur / largeur)
async function visuel(){const T=await tampon();if(s.signer!='oui')return{url:T,r:467/1100};
 if(!reg.signature)throw Error('Ajoute d\'abord ta signature, ou choisis « Tampon seul ».');
 const[a,g]=await Promise.all([image(T),image(reg.signature)]),W=1100,gw=630,gh=Math.min(330,gw*g.naturalHeight/g.naturalWidth),w=gh*g.naturalWidth/g.naturalHeight,c=document.createElement('canvas');
 c.width=W;c.height=Math.ceil(Math.max(467,348+gh));const x=c.getContext('2d');x.drawImage(a,0,0,W,467);x.drawImage(g,408,348,w,gh);return{url:c.toDataURL('image/png'),r:c.height/W}}
// Paraphe SLP en bas de chaque page : la signature en petit, seulement si le contrat est signé
// Redessinée en PNG standard : pdfmake lit mal les PNG à palette
const paraphe=async()=>{if(s.signer!='oui'||!reg.signature)return null;const i=await image(reg.signature),c=document.createElement('canvas');c.width=i.naturalWidth;c.height=i.naturalHeight;c.getContext('2d').drawImage(i,0,0);return{src:c.toDataURL('image/png'),naturalWidth:c.width,naturalHeight:c.height}};
// Aperçu : recalculé seulement quand le choix ou la signature change
function majVisuel(){const k=s.signer+'|'+(reg.signature||'').length;if(k==_visK)return;_visK=k;visuel().catch(()=>tampon().then(url=>({url}))).then(v=>{if(k!=_visK)return;_vis=v.url;const e=document.querySelector('#ct-papier .tampon');if(e)e.src=_vis}).catch(()=>{})}
// Image choisie : fond clair rendu transparent, recadrée sur le trait
async function litSignature(f){const u=URL.createObjectURL(f);try{const i=await image(u),k=Math.min(1,1200/Math.max(i.naturalWidth,i.naturalHeight)),c=document.createElement('canvas'),w=c.width=Math.max(1,Math.round(i.naturalWidth*k)),h=c.height=Math.max(1,Math.round(i.naturalHeight*k)),x=c.getContext('2d');
 x.fillStyle='#fff';x.fillRect(0,0,w,h);x.drawImage(i,0,0,w,h);const d=x.getImageData(0,0,w,h),p=d.data;let a=w,b=h,m=-1,n=-1;
 for(let q=0;q<p.length;q+=4){const l=(p[q]*3+p[q+1]*6+p[q+2])/10,o=Math.max(0,Math.min(255,(175-l)*3));p[q]=p[q+1]=p[q+2]=17;p[q+3]=o;if(o>90){const X=q/4%w,Y=q/4/w|0;if(X<a)a=X;if(X>m)m=X;if(Y<b)b=Y;if(Y>n)n=Y}}
 if(m<0)throw Error('Aucun trait trouvé sur cette image.');x.putImageData(d,0,0);const W=m-a+1,H=n-b+1,z=Math.min(1,700/W),t=document.createElement('canvas');t.width=Math.max(1,Math.round(W*z));t.height=Math.max(1,Math.round(H*z));t.getContext('2d').drawImage(c,a,b,W,H,0,0,t.width,t.height);return t.toDataURL('image/png')}finally{URL.revokeObjectURL(u)}}
const lib={},charge=u=>lib[u]??=new Promise((ok,ko)=>{const x=document.createElement('script');x.src=u;x.onload=ok;x.onerror=()=>{delete lib[u];ko(Error('chargement'))};document.head.append(x)});
const nom=x=>['Contrat',s.num,s.spectacle,s.client].filter(Boolean).join(' ').replace(/[^\p{L}\p{N} ._-]+/gu,' ').replace(/\s+/g,' ').trim().slice(0,110)+x;
const blobPDF=async()=>{const LOGO=await logo(),TP=await visuel(),PAR=await paraphe();const C='https://cdnjs.cloudflare.com/ajax/libs/pdfmake/0.2.12/';await charge(C+'pdfmake.min.js');await charge(C+'vfs_fonts.min.js');
 const T=x=>({text:runs(pts(x)).map(r=>({text:r.x,bold:r.b}))}),lay={hLineWidth:()=>.5,vLineWidth:()=>.5,hLineColor:()=>'#cfcbd9',vLineColor:()=>'#cfcbd9',paddingTop:()=>4,paddingBottom:()=>4};
 const tab=(w,rows,o={})=>({unbreakable:true,stack:[{table:{widths:w.map(x=>x+'%'),dontBreakRows:true,body:rows,...o},layout:lay,margin:[0,3,0,8]}]});
 const g=[],B=contrat(s);for(const b of B)g.push(b.titre?{text:b.titre,fontSize:18,bold:true,margin:[0,0,0,4]}:b.h?{text:b.h,fontSize:12.5,bold:true,margin:[0,9,0,4],headlineLevel:1}:b.p?{...T(b.p),margin:[0,0,0,5]}:b.ul?{ul:b.ul.map(T),margin:[6,0,0,6]}:b.t?tab(b.t.w.map(x=>x*.965),[...(b.t.head?[b.t.head.map(x=>({text:pts(x),bold:true,fillColor:'#f1eff5'}))]:[]),...b.t.rows.map(r=>r.map(T))]):{unbreakable:true,stack:[{text:'Signatures',fontSize:12.5,bold:true,margin:[0,9,0,4]},{...T(b.sig),margin:[0,0,0,5]},tab([48,48],[[{stack:[T(SIG[0]),{image:TP.url,width:180,margin:[0,16,0,6]}]},T(SIG[1])]],{heights:130})]});
 const doc={pageSize:'A4',pageMargins:[44,34,44,68],defaultStyle:{fontSize:10,lineHeight:1.08},info:{title:nom(''),author:'SLP'},content:[{image:LOGO,width:88,margin:[0,0,0,12]},...g],pageBreakBefore:(n,f)=>n.headlineLevel===1&&f.length===0,footer:(i,n)=>({margin:[44,10,44,0],fontSize:8,color:'#5b566b',stack:[{columns:[{width:'*',text:s.num?'Contrat n° '+s.num:''},...(PAR?[{width:'auto',text:'Paraphes : SLP'},{width:48,image:PAR.src,fit:[38,19],margin:[4,-7,0,-12]},{width:'auto',text:'Client ............   Page '+i+' / '+n}]:[{width:'auto',text:'Paraphes : ............   Page '+i+' / '+n}])],columnGap:3,margin:[0,0,0,5]},...PIED.map(x=>({text:x,alignment:'center'}))]})};
 return new Promise(ok=>pdfMake.createPdf(doc).getBlob(ok))};
const blobDOCX=async()=>{const LOGO=await logo(),TP=await visuel(),PAR=await paraphe();await charge('https://cdn.jsdelivr.net/npm/docx@8.5.0/build/index.umd.js');const D=docx;
 const R=(x,b0)=>runs(pts(x)).flatMap(r=>r.x.split('\n').map((l,i)=>new D.TextRun({text:l,bold:r.b||b0,break:i?1:0}))),P=(x,o={},b)=>new D.Paragraph({children:R(x,b),spacing:{after:100},...o});
 const cell=(x,w,hd,plus=[])=>new D.TableCell({width:{size:Math.round(w*96),type:D.WidthType.DXA},margins:{top:60,bottom:60,left:100,right:100},shading:hd?{fill:'F1EFF5'}:undefined,children:[P(x,{spacing:{after:0}},hd),...plus]});
 const bd={style:D.BorderStyle.SINGLE,size:4,color:'CFCBD9'},tab=(w,head,rows,hh,plus)=>new D.Table({width:{size:9600,type:D.WidthType.DXA},columnWidths:w.map(x=>Math.round(x*96)),borders:{top:bd,bottom:bd,left:bd,right:bd,insideHorizontal:bd,insideVertical:bd},rows:[...(head?[new D.TableRow({children:head.map((x,i)=>cell(x,w[i],true))})]:[]),...rows.map(r=>new D.TableRow({cantSplit:true,height:hh?{value:hh,rule:D.HeightRule.ATLEAST}:undefined,children:r.map((x,i)=>cell(x,w[i],false,i?[]:plus))}))]});
 const H=(x,l)=>new D.Paragraph({text:x,heading:l,keepNext:true,spacing:{before:200,after:80}}),esp=()=>new D.Paragraph({text:'',spacing:{after:40}});
 const im=Uint8Array.from(atob(LOGO.split(',')[1]),c=>c.charCodeAt(0)),g=[new D.Paragraph({children:[new D.ImageRun({data:im,transformation:{width:120,height:Math.round(120*LOGO_R)}})],spacing:{after:160}})];
 const tp=[new D.Paragraph({spacing:{before:240,after:60},children:[new D.ImageRun({data:Uint8Array.from(atob(TP.url.split(',')[1]),c=>c.charCodeAt(0)),transformation:{width:240,height:Math.round(240*TP.r)}})]})];
 for(const b of contrat(s)){if(b.titre)g.push(H(b.titre,D.HeadingLevel.HEADING_1));else if(b.h)g.push(H(b.h,D.HeadingLevel.HEADING_2));else if(b.p)g.push(P(b.p));else if(b.ul)b.ul.forEach(x=>g.push(P(x,{bullet:{level:0},spacing:{after:40}})));else if(b.t)g.push(tab(b.t.w,b.t.head,b.t.rows),esp());else g.push(H('Signatures',D.HeadingLevel.HEADING_2),P(b.sig,{keepNext:true}),tab([50,50],null,[SIG],2500,tp))}
 const st=(z)=>({run:{size:z,bold:true,color:'16131F',font:'Calibri'}});
 return D.Packer.toBlob(new D.Document({creator:'SLP',title:nom(''),styles:{default:{document:{run:{font:'Calibri',size:21}},heading1:st(34),heading2:st(25)}},sections:[{properties:{page:{size:{width:11906,height:16838},margin:{top:1000,bottom:1000,left:1150,right:1150}}},footers:{default:new D.Footer({children:[new D.Paragraph({alignment:D.AlignmentType.RIGHT,spacing:{after:60},children:[...(PAR?[new D.TextRun({size:16,text:(s.num?'Contrat n° '+s.num+' · ':'')+'Paraphes : SLP '}),new D.ImageRun({data:Uint8Array.from(atob(PAR.src.split(',')[1]),c=>c.charCodeAt(0)),transformation:{width:Math.round(24*PAR.naturalWidth/PAR.naturalHeight),height:24}})]:[]),new D.TextRun({size:16,children:[PAR?'  Client ............ · Page ':(s.num?'Contrat n° '+s.num+' · ':'')+'Paraphes : ............ · Page ',D.PageNumber.CURRENT,' / ',D.PageNumber.TOTAL_PAGES]})]}),...PIED.map(x=>new D.Paragraph({alignment:D.AlignmentType.CENTER,children:[new D.TextRun({size:16,color:'5B566B',text:x})]}))]})},children:g}]}))};
const CSS=`
#ctBox{position:fixed;inset:0;z-index:10001;background:var(--ink);color:var(--paper);overflow:auto;font-size:15px;line-height:1.5}
#ctBox *{box-sizing:border-box;min-width:0}#ctBox [hidden]{display:none!important}
#ctBox .top{position:sticky;top:0;z-index:3;display:flex;flex-wrap:wrap;gap:8px;align-items:center;padding:calc(10px + env(safe-area-inset-top)) 16px 10px;background:var(--ink-2);border-bottom:1px solid var(--line)}
#ctBox .top h2{margin:0;font-size:1.15rem;flex:1 1 200px}
#ctBox button{min-height:42px;padding:7px 14px;border:1px solid var(--line);border-radius:8px;background:var(--ink-2);color:var(--paper);font:inherit;cursor:pointer}
#ctBox button.go{background:var(--accent,#2563eb);border-color:transparent;color:#fff;font-weight:700}html[data-theme=dark] #ctBox button.go{color:#1b1300}#ctBox button:disabled{opacity:.5}
#ctBox :focus-visible{outline:3px solid var(--accent,#2563eb);outline-offset:2px}
#ct-etat{flex:1 1 100%;margin:0;font-size:.88rem;color:var(--muted)}#ct-etat:empty{display:none}
#ctBox .deux{display:grid;grid-template-columns:minmax(0,1fr)}#ct-form{padding:18px 16px 40px;max-width:820px}
#ctBox fieldset{border:0;margin:0 0 26px;padding:0;display:grid;grid-template-columns:repeat(6,minmax(0,1fr));gap:12px;align-items:end}
#ctBox legend{font-weight:700;font-size:1.15rem;padding:0;margin-bottom:10px}
#ctBox .c{display:block;font-size:.85rem;font-weight:600;color:var(--paper);margin:0}
#ctBox .c input,#ctBox .c select,#ctBox .c textarea{display:block;width:100%;min-height:44px;margin-top:4px;padding:9px 11px;border:1px solid var(--line);border-radius:8px;background:var(--ink-2);color:var(--paper);font:inherit;font-size:16px;font-weight:400}
#ctBox .w6{grid-column:span 6}#ctBox .w4{grid-column:span 4}#ctBox .w3{grid-column:span 3}#ctBox .w2{grid-column:span 2}
#ctBox .big input{font-size:20px;font-weight:700;border:2px solid var(--paper)}
#ctBox .sum{grid-column:span 6;background:var(--accent-soft,#e8effd);padding:12px 14px;border-radius:8px;display:flex;flex-wrap:wrap;gap:6px 26px}#ctBox .sum b{display:block;font-size:1.15rem}
#ctBox .hint{grid-column:span 6;margin:0;font-size:.88rem;color:var(--muted)}#ctBox .alerte{margin:0 0 18px;padding:10px 14px;border-radius:8px;border:1px solid var(--pink);font-size:.92rem}
#ctBox .seg{display:flex;border:1px solid var(--line);border-radius:8px;overflow:hidden;margin-top:4px;background:var(--ink-2)}#ctBox .seg label{flex:1;position:relative;text-align:center;margin:0;color:var(--paper);font-size:.88rem}
#ctBox .seg input{position:absolute;inset:0;width:100%;height:100%;opacity:0;margin:0}#ctBox .seg span{display:grid;place-items:center;min-height:42px;padding:3px 5px}#ctBox .seg input:checked+span{background:var(--paper);color:var(--ink)}#ctBox .seg input:focus-visible+span{outline:3px solid var(--accent,#2563eb);outline-offset:-3px}
#ct-cote{padding:18px 16px 40px;background:rgba(var(--tint),.06)}#ct-manque{font-size:.9rem;margin:0 0 12px}#ct-manque button{min-height:32px;padding:2px 10px;margin:3px 2px;font-size:.85rem}
#ct-papier{background:#fff;color:#16131f;padding:clamp(18px,5%,44px);font-size:14px;line-height:1.5;box-shadow:0 2px 14px #0003;max-width:820px;margin:auto}#ct-papier img{width:110px;display:block;margin-bottom:14px}
#ct-papier h1{font-size:24px!important;color:#16131f!important;-webkit-text-fill-color:#16131f!important;margin:0 0 6px}#ct-papier h2{font-size:17px;margin:20px 0 6px;color:#16131f}#ct-papier p{margin:0 0 8px;color:#16131f}#ct-papier ul{margin:0 0 8px;padding-left:20px}
#ct-papier table{width:100%;border-collapse:collapse;margin:8px 0 12px;font-size:13px;table-layout:fixed}#ct-papier td,#ct-papier th{border:1px solid #cfcbd9;padding:6px 8px;text-align:left;vertical-align:top;overflow-wrap:anywhere;color:#16131f;background:#fff;text-transform:none;letter-spacing:0;font-size:13px}#ct-papier th{background:#f1eff5}#ct-papier mark{background:#ffe88a;color:inherit;padding:0 3px}#ct-papier .sig td{height:110px}#ct-papier img.tampon{width:240px;max-width:100%;height:auto;margin:14px 0 4px}#ct-papier footer{margin-top:22px;padding-top:10px;border-top:1px solid #cfcbd9;text-align:center;font-size:11px;color:#5b566b}
#ctBox .bas{position:sticky;bottom:0;z-index:3;display:flex;gap:8px;padding:10px 16px calc(10px + env(safe-area-inset-bottom));background:var(--ink-2);border-top:1px solid var(--line)}#ctBox .bas button{flex:1}#ctBox .bas [aria-pressed=true]{background:var(--paper);color:var(--ink)}
@media(max-width:979px){#ctBox:not(.voir) #ct-cote,#ctBox.voir #ct-form{display:none}}
@media(min-width:980px){#ctBox .deux{grid-template-columns:minmax(0,46fr) minmax(0,54fr)}#ctBox .bas{display:none}}
#ctBox .lien{display:inline-grid;place-items:center;min-height:42px;padding:7px 14px;border:1px solid var(--line);border-radius:8px;color:var(--paper);text-decoration:none}#ctBox .cop button{display:flex;justify-content:space-between;gap:10px;align-items:center;width:100%;margin-top:4px;text-align:left;font-size:16px}#ctBox .cop span{overflow-wrap:anywhere;user-select:text}#ctBox .cop i{flex:none;font-style:normal;font-size:.8rem;color:var(--muted)}
.ct-t{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px;margin-bottom:14px}.ct-t div{padding:10px 12px;border:1px solid var(--line);border-top-width:4px;border-radius:10px;background:var(--ink-2);font-size:.88rem}.ct-t b{display:block;font-size:1.15rem;overflow-wrap:anywhere}.ct-t small{color:var(--muted)}
.ct-l{display:grid;grid-template-columns:1.6fr 1fr 1fr auto;gap:6px 14px;align-items:center;padding:12px 14px;border:1px solid var(--line);border-radius:10px;background:var(--ink-2);margin-bottom:8px}.ct-l small{display:block;color:var(--muted)}.ct-l .a{display:flex;flex-wrap:wrap;gap:6px;justify-content:flex-end}.ct-b{display:inline-block;padding:2px 10px;border-radius:99px;font-size:.8rem;font-weight:700;color:#10131c}
@media(max-width:760px){.ct-l{grid-template-columns:1fr 1fr}.ct-l>:first-child,.ct-l .a{grid-column:1/-1;justify-content:flex-start}}
@media(max-width:420px){#ctBox .w3{grid-column:span 6}}`;
function style(){if(document.getElementById('ctCss'))return;const e=document.createElement('style');e.id='ctCss';e.textContent=CSS;document.head.append(e)}
const etat=x=>{const e=$('etat');if(e)e.textContent=x||''};
function champ([id,l,w,t,d,x]){
 if(id=='#sgn')return'<div class="w6" id="ct-sgn"><input type="file" id="ct-sgfile" accept="image/*" hidden><button type="button" id="ct-sgb"></button> <span class="hint" id="ct-sgt"></span></div>';
 if(id=='#sum')return'<div class="sum" id="ct-sum"></div>';if(id=='#ann')return'<p class="hint" id="ct-ann"></p>';if(id=='~')return`<p class="hint">${esc(l)}</p>`;
 if(t=='seg')return`<div class="${w}" role="radiogroup" aria-label="${esc(l)}"><span class="c">${esc(l)}</span><div class="seg">${x.map(o=>`<label><input type="radio" name="ct-${id}" id="ct-${id}-${o[0]}" value="${o[0]}"><span>${esc(o[1])}</span></label>`).join('')}</div></div>`;
 if(t=='sel')return`<label class="c ${w}">${esc(l)}<select id="ct-${id}">${x.map(o=>`<option value="${esc(o[0])}">${esc(o[1])}</option>`).join('')}</select></label>`;
 const ph=x?` placeholder="${esc(x)}"`:'';
 if(t=='area')return`<label class="c ${w}">${esc(l)}<textarea id="ct-${id}" rows="3"${ph}></textarea></label>`;
 return`<label class="c ${w}" id="ct-l-${id}">${esc(l)}<input id="ct-${id}" type="${t=='date'||t=='time'?t:'text'}"${t=='num'?' inputmode="decimal"':''}${t=='list'?' list="ct-specs"':''}${ph}></label>`}
function dessine(){
 const c=calc(s);$('sum').innerHTML=c?[['TVA',c.tva],['Total TTC',c.ttc],['Acompte',c.ac],['Solde',c.solde]].map(r=>`<span>${r[0]}<b>${esc(eur(r[1]))}</b></span>`).join(''):'<span>Saisis le tarif HT : TVA, total TTC, acompte et solde se calculent tout seuls.</span>';
 $('ann').textContent=(num(s.a1)||0)<(num(s.acompte)||0)?`Si le client annule à plus de 90 jours, tu gardes ${pc(s.a1)} du prix HT et tu lui rends le reste de l'acompte.`:'Pourcentages calculés sur le prix HT.';
 $('papier').innerHTML=`<img alt="SLP" src="${_logoUrl||'/slp-logo-complet.png'}">`+contrat(s).map(b=>b.titre?`<h1>${web(b.titre)}</h1>`:b.h?`<h2>${web(b.h)}</h2>`:b.p?`<p>${web(b.p)}</p>`:b.ul?`<ul>${b.ul.map(x=>`<li>${web(x)}</li>`).join('')}</ul>`:b.t?`<table><colgroup>${b.t.w.map(w=>`<col style="width:${w}%">`).join('')}</colgroup>${b.t.head?`<tr>${b.t.head.map(x=>`<th>${web(x)}</th>`).join('')}</tr>`:''}${b.t.rows.map(r=>`<tr>${r.map(x=>`<td>${web(x)}</td>`).join('')}</tr>`).join('')}</table>`:`<h2>Signatures</h2><p>${web(b.sig)}</p><table class="sig"><tr>${SIG.map((x,i)=>`<td>${web(x)}${i?'':`<img class="tampon" alt="Tampon SLP" src="${_vis||TAMPON}">`}</td>`).join('')}</tr></table>`).join('')+`<footer>${PIED.map(esc).join('<br>')}</footer>`;
 majVisuel();$('sgb').textContent=reg.signature?'Remplacer ma signature':'Ajouter ma signature';$('sgt').textContent=reg.signature?'Signature enregistrée, visible seulement dans l\'admin.':'Une seule fois : photo ou image, elle servira à tous les contrats.';
 const m=Object.keys(OBL).filter(k=>!String(REG.includes(k)?reg[k]:s[k]).trim()&&!(k=='siret'&&s.immat.trim()));
 $('manque').innerHTML=m.length?'À compléter : '+m.map(k=>`<button type="button" data-k="${k}">${esc(OBL[k])}</button>`).join(''):'Tout est rempli, le contrat est prêt à envoyer.'}
let _logoUrl='';
function remplit(){for(const k in{...s,...reg}){const v=(REG.includes(k)?reg[k]:s[k])||'',e=$(k);if(e)e.value=v;else{const r=$(k+'-'+v);if(r)r.checked=true}}dessine()}
const vue=v=>{const b=document.getElementById('ctBox');b.classList.toggle('voir',v);$('v1').setAttribute('aria-pressed',!v);$('v2').setAttribute('aria-pressed',v);b.scrollTop=0};
const LAB_ST=r=>!r?'':r.etat=='ok'?' Feuille de route à jour.':r.etat=='different'?` Feuille de route non modifiée : l'agenda a ce spectacle au ${fr(r.date)}.`:' La feuille de route se remplira dès que la date sera dans l\'agenda.';
async function sauve(statut){
 if(regModif){reg=await api('/contrats-reglages',{method:'PUT',body:reg});regModif=false}
 let r;if(cur.id)r=await api('/contrats/'+cur.id,{method:'PUT',body:{data:s,...(statut?{statut}:{})}});
 else{r=await api('/contacts/'+cur.contact_id+'/contrats',{method:'POST',body:{data:s,devis_id:cur.devis_id,offre_id:cur.offre_id}});cur.id=r.id;if(statut)r=await api('/contrats/'+cur.id,{method:'PUT',body:{statut}})}
 s.num=r.num;$('num').value=r.num;cur.statut=r.statut;modif=false;cur.touche=true;$('statut').value=r.statut;dessine();
 etat('Enregistré.'+(statut=='signe'?(r.agenda&&r.agenda.manque?' Choisis le spectacle dans l\'agenda pour l\'ajouter au planning.':r.agenda&&r.agenda.conflit?' Attention : cette date était déjà occupée pour ce spectacle.':' Client signé, date dans l\'agenda.'):'')+LAB_ST(r.route));return r}
// Préremplissage : devis ou proposition retenus, fiche du contact, puis feuille de route existante
function sources(d){const L=LAB(),o=[];
 for(const v of d.devis||[])if(v.statut!='refuse')o.push({p:v.statut=='accepte'?0:2,devis_id:v.id,artiste:v.artiste,nom:L[v.artiste]||v.objet,ht:v.montant_ht,date:v.date_evenement,lib:'Devis '+(v.ref||'')});
 for(const v of d.offres||[])if(v.statut!='refusee'){let ok=[];try{ok=JSON.parse(v.choix_ok)||[]}catch(e){}
  const nb=String(v.choix||'').split(/\n/).filter(x=>x.trim()).length,moy=nb>1&&!ok.length&&!v.ajuste;
  o.push({p:v.statut=='acceptee'?1:3,offre_id:v.id,artiste:v.artiste,nom:ok.length?ok.map(x=>x.n).join(' + '):L[v.artiste]||v.objet,ht:moy?null:v.montant_ht,date:v.date_evenement,cond:v.complement,lib:'Proposition '+(v.ref||'')})}
 return o.sort((a,b)=>a.p-b.p)}
// Mairie : le signataire est toujours le maire, jamais le contact. Ce qui manque sur la fiche est lu dans l'annuaire de l'État.
const estMaire=q=>/\bmaire\b/i.test(q||'')&&!/adjoint|secr[ée]taire|direct/i.test(q);
const estMairie=c=>!!window.crmEstMairie&&crmEstMairie(c.categorie,c.organisation);
async function completeMairie(c){if(!estMairie(c))return;const i=c.infos={...c.infos};
 if(!estMaire(i.sign_qualite)){i.sign_prenom=i.sign_nom='';i.sign_qualite='Maire'}
 if(i.siret&&i.sign_nom&&(i.siege_adr||i.siege_cp))return;
 const x=await crmTrouveMairie(c).catch(()=>null);if(!x)return;
 if(!i.sign_nom&&x.sign_nom){i.sign_prenom=x.sign_prenom;i.sign_nom=x.sign_nom}
 if(!i.siege_adr&&!i.siege_cp)for(const k of['siege_adr','siege_cp','siege_ville'])i[k]=x[k];
 i.siret=i.siret||x.siret;i.forme=i.forme||'public'}
// Brouillon déjà enregistré : reprend de la fiche ce qui y a été ajouté depuis, sans toucher à ce qui a été saisi dans le contrat
function rafraichit(d){const c=d.contact,n=depuisFiche(d),m=estMairie(c),brut=[c.code_postal,c.ville].filter(Boolean).join(' '),fait=[];
 const met=(k,l)=>{if(n[k]&&n[k]!=s[k]){s[k]=n[k];if(l&&!fait.includes(l))fait.push(l)}};
 if(m&&!estMaire(s.qualite)){if(n.rep!=s.rep)fait.push('signataire');s.rep=n.rep;s.qualite=n.qualite}
 if(!s.adresse.trim()||s.adresse==brut)met('adresse','adresse');
 if(s.lieu_ville==(c.ville||'')&&s.lieu_cp==(c.code_postal||'')&&!s.lieu_adr){met('lieu_cp','lieu');met('lieu_ville','lieu')}
 for(const[k,l]of[['siret','SIRET'],['immat','RCS ou RNA'],['rep','signataire'],['qualite','signataire'],['licorg','licence'],['decision','délibération'],['lieu_nom','lieu'],['lieu_adr','lieu'],['jauge','jauge'],['heure','heure'],['acces','accès']])if(!String(s[k]||'').trim())met(k,l);
 s.tel=n.tel||s.tel;s.email=n.email||s.email;const j=c.infos||{};if(j.j_nom){s.csur=j.j_nom;s.ctel=j.j_tel||''}
 return fait}
function depuisFiche(d,src){const c=d.contact,m=estMairie(c),meme=(a,b)=>String(a||'').trim().toLowerCase()==String(b||'').trim().toLowerCase(),n=[c.prenom,c.nom].filter(Boolean).join(' '),i=c.infos||{},sg=[i.sign_prenom,i.sign_nom].filter(Boolean).join(' '),ici=i.siege_cp&&(!c.ville||meme(c.ville,i.siege_ville)),siege=[String(i.siege_adr||'').replace(/\bRd(?= ?\d)/,'RD'),[i.siege_cp,i.siege_ville].filter(Boolean).join(' ')].filter(Boolean).join(', '),plus={};
 for(const k of['siret','immat','licorg','decision','lieu_nom','lieu_adr','cadre','jauge','heure','acces'])if(i[k])plus[k]=i[k];
 return{...DEF,...plus,type:i.forme||(/mairie|commune|ville de|communaut/i.test([c.categorie,c.organisation].join(' '))?'public':'prive'),client:c.organisation||n,adresse:siege||[c.code_postal,c.ville].filter(Boolean).join(' '),rep:sg||(m?'':n),qualite:i.sign_qualite||(m?'Maire':sg?'':c.fonction)||'',tel:c.telephone||'',email:c.email||'',csur:i.j_nom||n,ctel:i.j_tel||(i.j_nom?'':c.telephone)||'',lieu_cp:i.lieu_cp||(i.lieu_ville?'':ici?i.siege_cp:c.code_postal)||'',lieu_ville:i.lieu_ville||(ici&&i.siege_ville)||c.ville||'',
 spectacle:(src&&src.nom)||'',artiste:(src&&src.artiste)||'',ht:src&&src.ht!=null?String(src.ht).replace('.',','):'',date:(src&&src.date)||c.date_evenement||''}}
const h5=v=>{const m=String(v||'').match(/^(\d{1,2})\s*[h:]\s*(\d{2})?/i);return m?m[1].padStart(2,'0')+':'+(m[2]||'00'):''};
async function depuisRoute(){if(!s.artiste||!s.date)return false;const{route:r}=await api('/contrats-route?artiste='+encodeURIComponent(s.artiste)+'&date='+s.date).catch(()=>({}));if(!r)return false;
 let pas=[];try{pas=JSON.parse(r.timing_steps)||[]}catch(e){}const q=n=>h5((pas.find(p=>p.etape==n)||{}).heure);
 const v={lieu_nom:r.venue_name,lieu_adr:r.venue_address,lieu_cp:r.venue_postal_code,lieu_ville:r.venue_city,heure:h5(r.event_time),acces:h5(r.arrival_time),balances:q('Installation / balances'),demontage:q('Démontage / départ'),duree:r.duration,nrepas:r.meal_count,nhotel:r.hotel_rooms,csur:r.venue_contact_name,ctel:r.venue_contact_phone,cslp:r.slp_contact_name,ctslp:r.slp_contact_phone};
 for(const k in v)if(v[k])s[k]=v[k];return true}
async function ouvre(contactId,contratId,quand){
 style();const d=await api('/contacts/'+contactId);reg=await api('/contrats-reglages');regModif=false;_logoUrl=await logo().catch(()=>'');fini=quand;
 const k=contratId&&(d.contrats||[]).find(x=>x.id==contratId),src=k?[]:sources(d);
 cur=k?{id:k.id,contact_id:contactId,statut:k.statut}:{contact_id:contactId,statut:'brouillon',devis_id:src[0]&&src[0].devis_id,offre_id:src[0]&&src[0].offre_id};
 if(!k||k.statut=='brouillon')await completeMairie(d.contact);
 s=k?{...DEF,...k.data}:depuisFiche(d,src[0]);const rt=k?false:await depuisRoute(),maj=k&&k.statut=='brouillon'?rafraichit(d):[];modif=!k||maj.length>0;
 document.getElementById('ctBox')?.remove();const b=document.createElement('div');b.id='ctBox';b.setAttribute('role','dialog');b.setAttribute('aria-label','Contrat de cession');
 b.innerHTML=`<div class="top"><h2>Contrat de cession</h2><label class="c"><select id="ct-statut" aria-label="Statut du contrat">${Object.entries(STAT).map(x=>`<option value="${x[0]}">${x[1][0]}</option>`).join('')}</select></label><button class="go" id="ct-ok">Enregistrer</button><button id="ct-pdf">PDF</button><button id="ct-word">Word</button><button id="ct-ferme">Fermer</button><p id="ct-etat" role="status"></p></div>
 <div class="deux"><form id="ct-form" autocomplete="off">${/particulier/i.test(d.contact.categorie||'')?'<p class="alerte">Ce contact est un particulier : ce modèle est prévu pour les mairies, associations et entreprises. Un particulier a des droits en plus (droit de la consommation).</p>':''}
 ${src.length>1?`<fieldset><label class="c w6">Reprendre les infos de<select id="ct-src">${src.map((x,i)=>`<option value="${i}">${esc([x.lib.trim(),x.nom,x.ht!=null&&eur(x.ht)+' HT',fr(x.date)].filter(Boolean).join(' · '))}</option>`).join('')}</select></label></fieldset>`:''}
 <p class="hint" id="ct-cond" style="margin-bottom:14px"></p>${F().map(g=>`<fieldset><legend>${esc(g[0])}</legend>${g[1].map(champ).join('')}</fieldset>`).join('')}<datalist id="ct-specs">${[...new Set(Object.entries(LAB()).filter(a=>a[0]!='voice-of-freedom').map(a=>a[1]))].map(x=>`<option value="${esc(x)}">`).join('')}</datalist></form>
 <section id="ct-cote" aria-label="Aperçu du contrat"><p id="ct-manque"></p><article id="ct-papier"></article></section></div>
 <div class="bas"><button id="ct-v1" aria-pressed="true">Remplir</button><button id="ct-v2" aria-pressed="false">Voir le contrat</button></div>`;
 document.body.append(b);const cond=x=>$('cond').textContent=x&&x.cond?'Conditions notées sur la proposition : '+x.cond:'';cond(src[0]);
 $('statut').value=cur.statut;remplit();etat(k?(k.statut=='signe'?'Contrat signé : toute modification du contenu demande un avenant signé.':maj.length?'Repris de la fiche client : '+maj.join(', ')+'. Vérifie puis enregistre.':''):'Prérempli depuis la fiche'+(rt?' et la feuille de route':'')+'. Vérifie puis enregistre.');
 $('form').addEventListener('submit',e=>e.preventDefault());
 $('sgb').onclick=()=>$('sgfile').click();
 $('sgfile').onchange=async e=>{const f=e.target.files[0];e.target.value='';if(!f)return;try{const g=await litSignature(f),r=await api('/contrats-reglages',{method:'PUT',body:{signature:g}});reg.signature=r.signature;_visK='';dessine();etat('Signature enregistrée.')}catch(x){etat(x.message)}};
 $('form').addEventListener('input',e=>{const t=e.target,n=(t.type=='radio'?t.name:t.id).slice(3);if(REG.includes(n)){reg[n]=t.value;regModif=true}else if(n in DEF){s[n]=t.value;if(n=='spectacle'){const a=Object.entries(LAB()).find(x=>x[1]==t.value);if(a){s.artiste=a[0];$('artiste').value=a[0]}}if(n=='artiste'&&!s.spectacle){s.spectacle=LAB()[t.value]||'';$('spectacle').value=s.spectacle}}else return;modif=true;dessine()});
 if($('src'))$('src').onchange=async e=>{const x=src[e.target.value],n=depuisFiche(d,x);cur.devis_id=x.devis_id;cur.offre_id=x.offre_id;for(const q of['spectacle','artiste','ht','date'])s[q]=n[q];await depuisRoute();cond(x);modif=true;remplit()};
 const occupe=async(t,f)=>{t.disabled=true;try{await f()}catch(e){etat(e.message||'Erreur, réessaie.')}t.disabled=false};
 $('ok').onclick=e=>occupe(e.target,()=>sauve());
 $('statut').onchange=async e=>{const v=e.target.value;if(v=='signe'&&!confirm('Contrat signé par le client ?\n\nLe contact passe en client, le montant compte dans les contrats signés et la date est ajoutée ou validée dans l\'agenda SLP.')){e.target.value=cur.statut;return}try{await sauve(v)}catch(x){e.target.value=cur.statut;etat(x.message)}};
 const sort=(f,x)=>async()=>{if(modif||regModif||!cur.id)await sauve();etat('Préparation du fichier…');const u=URL.createObjectURL(await f()),a=document.createElement('a');a.href=u;a.download=nom(x);document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(u),60000);etat('Fichier prêt : '+nom(x))};
 $('pdf').onclick=e=>occupe(e.target,sort(blobPDF,'.pdf'));$('word').onclick=e=>occupe(e.target,sort(blobDOCX,'.docx'));
 $('ferme').onclick=()=>{if(modif&&!confirm('Fermer sans enregistrer les changements ?'))return;b.remove();if(cur.touche&&fini)fini()};
 $('v1').onclick=()=>vue(false);$('v2').onclick=()=>vue(true);
 $('manque').onclick=e=>{const q=e.target.dataset.k;if(q){vue(false);$(q).focus();$(q).scrollIntoView({block:'center'})}}}
const ouvrir=(...a)=>ouvre(...a).catch(e=>alert('Contrat impossible à ouvrir : '+e.message));
const ligne=(k,avec)=>{const st=STAT[k.statut]||STAT.brouillon,c=calc(k.data);return`<div class="ct-l"><div><b>${esc(k.num||'Contrat')}</b> ${esc(k.data.spectacle||'')}<small>${esc(avec?(k.organisation||[k.prenom,k.nom].filter(Boolean).join(' ')||k.data.client):k.data.lieu_ville)}</small></div><div>${esc(fr(k.data.date)||'Date à fixer')}<small>${k.actu_id?'Feuille de route reliée':'Pas encore dans l\'agenda'}</small></div><div><b>${c?esc(eur(c.ht))+' HT':'Tarif à saisir'}</b><small><span class="ct-b" style="background:${st[1]}">${st[0]}</span> ${pastille(k)}</small></div><div class="a"><button type="button" class="period-btn" data-o="${k.id}" data-c="${k.contact_id}">Ouvrir</button><button type="button" class="period-btn" data-i="${k.id}">Facturer</button>${avec?`<button type="button" class="period-btn" data-f="${k.contact_id}">Fiche client</button>`:`<button type="button" class="period-btn" data-j="${k.id}">Joindre le signé</button><button type="button" class="period-btn" data-x="${k.id}" style="color:var(--pink)">Supprimer</button>`}</div></div>`};
// ---- Facturation : les factures s'éditent dans Indy (pas de connexion officielle possible), le contrat fournit tout ce qu'il faut y saisir et garde le suivi ----
const pub=k=>k.data.type=='public',auj=()=>new Date().toLocaleDateString('sv-SE');
// Les deux factures d'un contrat signé : montant TTC et état. Le solde tient compte de l'acompte réellement facturé.
const ETF={faire:['à facturer','#f59e0b'],attente:['à encaisser','#2f9bff'],ok:['réglé','#22c55e'],venir:['à venir','#94a3b8']};
function montants(d,f){const c=calc(d);if(!c)return null;const a=f&&f.ac_num&&num(f.ac_ttc)!=null?num(f.ac_ttc):c.ac;return{...c,acf:a,solf:Math.round((c.ttc-a)*100)/100}}
function factures(k){const f=k.fact||{},c=montants(k.data,f),j=k.data.date;if(k.statut!='signe'||!c)return[];
 const du=j&&(pub(k)?j<auj():j<=new Date(Date.now()+30*864e5).toLocaleDateString('sv-SE')),e=(p,t)=>f[p+'_paye']?'ok':f[p+'_num']?'attente':t?'faire':'venir';
 return[...(c.acf>0?[{nom:'Acompte',m:c.acf,e:e('ac',true)}]:[]),...(c.solf>0?[{nom:c.acf>0?'Solde':'Facture',m:c.solf,e:e('so',du)}]:[])]}
const pastille=k=>factures(k).map(x=>`<span class="ct-b" style="margin-top:3px;background:${ETF[x.e][1]}">${x.nom} ${esc(eur(x.m))} ${ETF[x.e][0]}</span>`).join(' ');
const bilan=l=>{const t={faire:[0,0],attente:[0,0],ok:[0,0]};l.forEach(k=>factures(k).forEach(x=>{if(t[x.e]){t[x.e][0]+=x.m;t[x.e][1]++}}));if(!t.faire[1]&&!t.attente[1]&&!t.ok[1])return'';
 return`<div class="ct-t">${[['À facturer','faire'],['À encaisser','attente'],['Encaissé','ok']].map(([n,e])=>`<div style="border-color:${ETF[e][1]}">${n}<b>${esc(eur(Math.round(t[e][0]*100)/100))}</b><small>TTC, ${t[e][1]} facture${t[e][1]>1?'s':''}</small></div>`).join('')}</div>`};
const csvIndy=(d,part)=>{const a=d.adresse.match(/^(.*?)[,\s]*\b(\d{5})\s+(.+)$/)||[0,d.adresse,'',''],n=d.rep.split(/\s+/),q=v=>/[",\n]/.test(v)?'"'+v.replace(/"/g,'""')+'"':v;
 return[['Type','Nom de famille','Prénom','Nom d\'entreprise','N° SIRET','N° de TVA','Adresse facturation','Ville facturation','Code postal','Pays (Alpha-2)','Adresse livraison','Ville livraison','Code postal','Pays','Téléphone','Email(s)','Informations supplémentaires'],
 [part?'PARTICULIER':'ENTREPRISE',part?n.slice(1).join(' '):'',part?n[0]:'',part?'':d.client,part?'':d.siret.replace(/\s/g,''),'',a[1].trim(),a[3].trim(),a[2],'FR','','','','',d.tel,d.email,'']].map(l=>l.map(v=>q(String(v||''))).join(',')).join('\r\n')};
async function facturer(id,apres,deja){
 style();const k=await api('/contrats/'+id),d=k.data,c=montants(d,k.fact);if(!c)return alert('Saisis d\'abord le tarif dans le contrat.');
 const f=k.fact||{},pub=d.type=='public',part=!d.siret&&!d.immat&&(!d.client||d.client==d.rep),acHT=Math.round(c.ht*(num(d.acompte)||0))/100;
 const lib='Cession du droit de représentation : '+(d.spectacle||'spectacle')+(d.date?', le '+fr(d.date):'')+(d.lieu_ville?' à '+d.lieu_ville:'')+' (contrat '+k.num+')',n2=n=>n.toFixed(2).replace('.',',');
 const cop=(l,v,w)=>`<div class="${w||'w3'} cop"><span class="c">${esc(l)}</span><button type="button" data-v="${esc(v)}"${v?'':' disabled'}><span>${esc(v||'À compléter dans le contrat')}</span><i aria-hidden="true">copier</i></button></div>`;
 const ch=(i,l,t,w)=>`<label class="c ${w||'w2'}">${esc(l)}<input id="cf-${i}" type="${t||'text'}" value="${esc(f[i]||'')}"></label>`;
 const pdf=t=>`<div class="w6">${(k.fichiers||[]).filter(x=>x.kind==t).map(x=>`<button type="button" data-voir="${x.id}" style="margin:0 6px 6px 0">📄 ${esc(x.nom)}</button>`).join('')}<button type="button" data-pdf="${t}">Joindre la facture (PDF)</button></div>`;
 const b=document.createElement('div');b.id='ctBox';b.setAttribute('role','dialog');b.setAttribute('aria-modal','true');b.setAttribute('aria-label','Facturation');
 b.innerHTML=`<div class="top"><h2>Facturer le contrat ${esc(k.num)}</h2><a class="lien" href="https://app.indy.fr/facturation/factures" target="_blank" rel="noopener">Ouvrir Indy</a><button type="button" class="go" id="cf-ok">Enregistrer</button><button type="button" id="cf-non">Fermer</button><p id="cf-etat" role="status" class="hint" style="flex:1 1 100%"></p></div>
 <div style="padding:18px 16px 60px;max-width:820px;margin:auto">
 ${k.statut!='signe'?'<p class="alerte">Ce contrat n\'est pas encore marqué « Signé ». Attends la signature avant de facturer l\'acompte.</p>':''}
 <fieldset><legend>1. Le client dans Indy</legend><p class="hint">${part?'Particulier : importe le fichier ci-dessous, ou saisis son nom et son adresse.':'Nouveau client, puis colle le SIRET : Indy retrouve le nom et l\'adresse.'} Touche une case pour la copier.</p>
 ${part?'':cop('SIRET',d.siret.replace(/\s/g,''))}${cop('Client',d.client||d.rep)}${cop('Adresse',d.adresse,'w6')}${cop('Email',d.email)}${cop('Téléphone',d.tel)}
 <p class="hint"><button type="button" id="cf-csv">Fichier client pour Indy (.csv)</button></p></fieldset>
 <fieldset><legend>2. Le devis dans Indy</legend><p class="hint">Crée un devis avec cette ligne, puis marque-le comme signé. Les factures partent de ce devis.</p>
 ${cop('Désignation',lib,'w6')}${cop('Prix HT',n2(c.ht),'w2')}${cop('TVA (%)',String(num(d.tva)||0).replace('.',','),'w2')}${cop('Total TTC',n2(c.ttc),'w2')}</fieldset>
 ${pub?`<fieldset><legend>Références de la mairie</legend><p class="hint">À demander à la mairie avant de facturer. Si elle les exige, une facture sans ces références est rejetée.</p>${ch('service','Code service','text','w3')}${ch('engagement','N° d\'engagement ou bon de commande','text','w3')}</fieldset>`:''}
 ${c.ac?`<fieldset><legend>3. Facture d'acompte (${pc(d.acompte)})</legend><p class="hint">Sur le devis signé : « Créer une facture d'acompte ».</p>${cop('Acompte TTC',n2(c.ac))}${cop('Acompte HT',n2(acHT))}${ch('ac_num','N° de facture Indy')}${ch('ac_date','Émise le','date')}${ch('ac_paye','Réglée le','date')}${ch('ac_ttc','Montant TTC facturé, si différent','text','w3')}${pdf('acompte')}</fieldset>`:''}
 ${c.solf>0?`<fieldset><legend>${c.ac?'4. Facture de solde':'3. Facture'}</legend><p class="hint">${pub?'Après le spectacle':'Avant le spectacle (réglée au plus tard le jour J)'}, sur le même devis : ${c.ac?'« Créer la facture de solde ». Indy déduit l\'acompte.':'crée la facture.'}</p>${cop(c.ac?'Solde TTC':'Total TTC',n2(c.solf),'w6')}${ch('so_num','N° de facture Indy')}${ch('so_date','Émise le','date')}${ch('so_paye','Réglée le','date')}${pdf('solde')}</fieldset>`:''}</div>`;
 document.body.append(b);const G=i=>document.getElementById('cf-'+i),dit=x=>{G('etat').textContent=x},lit=()=>{const o={};['ac_num','ac_date','ac_paye','ac_ttc','so_num','so_date','so_paye','service','engagement'].forEach(i=>{if(G(i))o[i]=G(i).value.trim()});return o};
 let base=JSON.stringify(lit()),touche=!!deja;if(deja)dit('Facture jointe.');
 const inp=document.createElement('input');inp.type='file';inp.accept='application/pdf,.pdf';let genre='';
 inp.onchange=async()=>{const q=inp.files[0];if(!q)return;dit('Envoi du PDF…');try{await enreg();const r=await fetch('/api/admin/crm/fichiers?kind='+genre+'&parent='+id+'&nom='+encodeURIComponent(q.name),{method:'POST',headers:{Authorization:'Bearer '+token,'Content-Type':'application/pdf'},body:q});if(!r.ok)throw Error((await r.json().catch(()=>({}))).error||'Erreur '+r.status);b.remove();await facturer(id,apres,true)}catch(x){dit(x.message)}};
 b.onclick=async e=>{const y=e.target.closest('[data-pdf]'),z=e.target.closest('[data-voir]');if(y){genre=y.dataset.pdf;inp.value='';return inp.click()}
  if(z){const w=window.open('','_blank');try{const r=await fetch('/api/admin/crm/fichiers/'+z.dataset.voir,{headers:{Authorization:'Bearer '+token}});if(!r.ok)throw Error('PDF introuvable');const u=URL.createObjectURL(await r.blob());if(w)w.location=u;else location.href=u}catch(x){if(w)w.close();dit(x.message)}return}
  const x=e.target.closest('[data-v]');if(!x)return;try{await navigator.clipboard.writeText(x.dataset.v);b.querySelectorAll('.cop i').forEach(i=>i.textContent='copier');x.lastElementChild.textContent='copié ✓';dit('Copié : '+x.dataset.v)}catch(_){dit('Copie impossible ici : reste appuyé sur le texte pour le copier.')}};
 const enreg=async()=>{const o=lit();if(o.ac_ttc&&num(o.ac_ttc)==null)throw Error('Montant de l\'acompte illisible.');if(o.ac_num&&!o.ac_ttc)o.ac_ttc=G('ac_ttc').value=n2(c.ac);for(const p of['ac','so'])if(o[p+'_num']&&!o[p+'_date'])o[p+'_date']=G(p+'_date').value=auj();await api('/contrats/'+id+'/facture',{method:'PUT',body:o});base=JSON.stringify(lit());touche=true;
  const m=montants(d,o),z=[...b.querySelectorAll('.cop')].find(x=>x.textContent.startsWith('Solde TTC'));if(z){const q=z.querySelector('button');q.dataset.v=q.firstElementChild.textContent=n2(m.solf)}};
 G('ok').onclick=async()=>{try{await enreg();dit('Enregistré.')}catch(x){dit(x.message)}};
 G('non').onclick=()=>{if(JSON.stringify(lit())!=base&&!confirm('Fermer sans enregistrer les changements ?'))return;b.remove();if(touche&&apres)apres()};
 G('csv').onclick=()=>{if(!part&&!/^\d{14}$/.test(d.siret.replace(/\s/g,'')))return dit('Il manque le SIRET dans le contrat : Indy le demande pour une entreprise.');const u=URL.createObjectURL(new Blob([csvIndy(d,part)],{type:'text/csv;charset=utf-8'})),a=document.createElement('a');a.href=u;a.download='client-indy-'+k.num+'.csv';b.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(u),60000);dit('Fichier prêt. Dans Indy : Clients, puis « Importer des clients ».')}}
const branche=(el,apres)=>el.querySelectorAll('[data-i]').forEach(b=>b.onclick=()=>facturer(b.dataset.i,apres).catch(e=>alert(e.message)));
// Bloc « Contrat » de la fiche contact (admin-crm.js)
window.slpContratBloc=(el,d,rafraichir,voirPdf,avant)=>{style();const go=async k=>{try{if(avant)await avant()}catch(e){alert('Fiche non enregistrée : '+e.message);return}ouvrir(d.contact.id,k,rafraichir)};const L=d.contrats||[],pj=(d.fichiers||[]).filter(f=>f.kind=='contrat');
 el.innerHTML=`<div class="crm-sec crm-doc" style="--dc:#22c55e"><h4>③ 📝 Contrat de cession</h4><p class="crm-sub">Prérempli avec cette fiche et la proposition ou le devis retenu. Une fois enregistré, il complète la feuille de route.</p>${L.map(k=>ligne(k)+pj.filter(f=>f.parent_id==k.id).map(f=>`<p style="margin:0 0 8px"><a href="#" data-p="${f.id}" data-n="${esc(f.nom)}">📄 ${esc(f.nom)}</a></p>`).join('')).join('')}<button type="button" class="period-btn" data-neuf>${L.length?'Préparer un autre contrat':'Préparer le contrat'}</button><input type="file" accept="application/pdf,.pdf" hidden></div>`;
 const inp=el.querySelector('input[type=file]');let cible=0;
 el.querySelector('[data-neuf]').onclick=()=>go(null);el.querySelectorAll('[data-o]').forEach(b=>b.onclick=()=>go(b.dataset.o));
 branche(el,rafraichir);
 el.querySelectorAll('[data-p]').forEach(a=>a.onclick=e=>{e.preventDefault();voirPdf(a.dataset.p,a.dataset.n)});
 el.querySelectorAll('[data-j]').forEach(b=>b.onclick=()=>{cible=b.dataset.j;inp.value='';inp.click()});
 inp.onchange=async()=>{const f=inp.files[0];if(!f)return;try{const r=await fetch('/api/admin/crm/fichiers?kind=contrat&parent='+cible+'&nom='+encodeURIComponent(f.name),{method:'POST',headers:{Authorization:'Bearer '+token,'Content-Type':'application/pdf'},body:f});if(!r.ok)throw Error((await r.json().catch(()=>({}))).error||'Erreur '+r.status);rafraichir()}catch(e){alert(e.message)}};
 el.querySelectorAll('[data-x]').forEach(b=>b.onclick=async()=>{if(!confirm('Supprimer ce contrat et ses PDF ? L\'agenda et la feuille de route ne changent pas.'))return;try{await api('/contrats/'+b.dataset.x,{method:'DELETE'});rafraichir()}catch(e){alert(e.message)}})};
// Onglet « Contrats »
window.slpContratsListe=async()=>{style();const t=document.getElementById('tab-crmcontrats');if(!t)return;const moi=window.slpContratsListe;
 t.innerHTML='<h2>Contrats de cession</h2><p class="vz-sub">Tous les contrats, reliés aux fiches clients et aux feuilles de route.</p><div id="ctNeuf" style="display:flex;flex-wrap:wrap;gap:8px;margin:14px 0"></div><div id="ctListe"><p class="vz-note">Chargement…</p></div>';
 try{const[a,c]=await Promise.all([api('/contrats'),api('/contacts')]);const nm=x=>x.organisation||[x.prenom,x.nom].filter(Boolean).join(' ')||x.email||'Sans nom',C=(c.contacts||[]).filter(x=>(x.marque||'slp')=='slp').sort((x,y)=>nm(x).localeCompare(nm(y),'fr'));
 document.getElementById('ctNeuf').innerHTML=`<select id="ctQui" aria-label="Client du nouveau contrat" style="flex:1 1 240px;max-width:460px;min-height:42px;padding:8px 12px;border:1px solid var(--line);border-radius:8px;background:var(--ink-2);color:var(--paper);font-size:16px"><option value="">Choisir un client du CRM…</option>${C.map(x=>`<option value="${x.id}">${esc(nm(x)+(x.ville&&x.organisation?' ('+x.ville+')':''))}</option>`).join('')}</select><button type="button" class="period-btn" id="ctGo">Nouveau contrat</button>`;
 document.getElementById('ctGo').onclick=()=>{const v=document.getElementById('ctQui').value;if(v)ouvrir(v,null,moi);else document.getElementById('ctQui').focus()};
 const l=document.getElementById('ctListe');l.innerHTML=bilan(a.contrats)+a.contrats.map(k=>ligne(k,true)).join('')||'<p class="vz-note">Aucun contrat pour le moment. Choisis un client ci-dessus pour préparer le premier.</p>';
 l.querySelectorAll('[data-o]').forEach(b=>b.onclick=()=>ouvrir(b.dataset.c,b.dataset.o,moi));l.querySelectorAll('[data-f]').forEach(b=>b.onclick=()=>window.crmFiche&&crmFiche(+b.dataset.f));branche(l,moi)}catch(e){document.getElementById('ctListe').innerHTML=`<p class="vz-note">Erreur : ${esc(e.message)}</p>`}};
})();
