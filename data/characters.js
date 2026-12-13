// Selectable player characters. Each sprite is a single static side-profile
// illustration (background removed at runtime by js/character-sprite.js);
// see js/game.js for how it's animated (whole-sprite transforms only).
// `names` gives the spoken/written form of each character's name per
// alphabet language, for the win phrase ("Поздравляю, {name}!" etc.) —
// same approach the spec used for Аня/Anya/Anja.
window.CHARACTERS = [
  {
    "id": "anya",
    "name": "Аня",
    "src": "assets/img/girl-anya.webp",
    "names": { "ru": "Аня", "uk": "Аня", "en": "Anya", "hr": "Anja" }
  },
  {
    "id": "sasha",
    "name": "Сашка",
    "src": "assets/img/girl-sasha.webp",
    "names": { "ru": "Сашка", "uk": "Сашка", "en": "Sasha", "hr": "Saška" }
  },
  {
    "id": "lidia",
    "name": "Лідія",
    "src": "assets/img/girl-lidia.webp",
    "names": { "ru": "Лидия", "uk": "Лідія", "en": "Lidia", "hr": "Lidija" }
  }
];
