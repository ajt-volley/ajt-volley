// ===== Réglages — Volley AJT Le Taillan =====
// 1. Supabase : collez l'URL du projet et la clé publique ("anon public" ou "publishable").
//    Laissées vides, la page fonctionne en mode démonstration (réponses gardées sur l'appareil).
//    N'y mettez JAMAIS la clé "service_role" / "secret".
// 2. Créneaux, lieu et vacances : modifiables ci-dessous.
window.VOLLEY_CONFIG = {
  supabaseUrl: "https://zjxvkcmtbixtcqepxxhu.supabase.co",
  supabaseKey: "sb_publishable_Zo5xG_kMbxGOgMYV-4gIng_vY_8r1TL",

  club: "Volley AJT",
  // Nom du groupe WhatsApp rappelé à l'administrateur au moment d'envoyer un message
  groupeWhatsApp: "Volley-ball Taillan 2023-2024",
  // Jours habituels (0 = dimanche, 1 = lundi … 4 = jeudi) : [début, fin] en heures décimales (17.5 = 17h30)
  creneaux: { 1: [17.5, 19.5], 4: [17.5, 19.5] },

  lieu: {
    nom: "Collège du Taillan-Médoc",
    adresse: "129 Av. de Soulac, 33320 Le Taillan-Médoc",
    lat: null, lon: null          // facultatif : coordonnées GPS exactes de l'entrée du gymnase
  },

  // Lundi qui précède un mardi férié (et vendredi qui suit un jeudi férié) : pas de séance
  ponts: true,

  // Vacances scolaires zone A (Bordeaux). debut = 1er jour de vacances, fin = jour de reprise des cours.
  // Ce calendrier sert de secours : l'administrateur peut l'enregistrer dans la base (bouton « Vacances »).
  vacances: [
    { nom: "Noël 2026",                debut: "2026-12-19", fin: "2027-01-04" },
    { nom: "Hiver 2027",               debut: "2027-02-13", fin: "2027-03-01" },
    { nom: "Printemps 2027",           debut: "2027-04-10", fin: "2027-04-26" },
    { nom: "Pont de l'Ascension 2027", debut: "2027-05-07", fin: "2027-05-10" },
    { nom: "Été 2027",                 debut: "2027-07-03", fin: "2027-09-02" },
    { nom: "Toussaint 2027",           debut: "2027-10-23", fin: "2027-11-08" },
    { nom: "Noël 2027",                debut: "2027-12-18", fin: "2028-01-03" },
    { nom: "Hiver 2028",               debut: "2028-02-19", fin: "2028-03-06" },
    { nom: "Printemps 2028",           debut: "2028-04-22", fin: "2028-05-09" },
    { nom: "Pont de l'Ascension 2028", debut: "2028-05-25", fin: "2028-05-29" }
  ]
};
