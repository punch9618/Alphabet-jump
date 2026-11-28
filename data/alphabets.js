// Alphabet data, editable without touching any game logic.
// Plain data on `window` (not fetched as JSON) so the game also works when
// index.html is opened directly as a file, with no local server.
window.ALPHABETS = {
  "ru": {
    "name": "Русский",
    "letters": ["А","Б","В","Г","Д","Е","Ё","Ж","З","И","Й","К","Л","М","Н","О","П","Р","С","Т","У","Ф","Х","Ц","Ч","Ш","Щ","Ъ","Ы","Ь","Э","Ю","Я"],
    "letterNames": { "Ъ": "твёрдый знак", "Ь": "мягкий знак" },
    "winPhraseTemplate": "Поздравляю, {name}!"
  },
  "uk": {
    "name": "Українська",
    "letters": ["А","Б","В","Г","Ґ","Д","Е","Є","Ж","З","И","І","Ї","Й","К","Л","М","Н","О","П","Р","С","Т","У","Ф","Х","Ц","Ч","Ш","Щ","Ь","Ю","Я"],
    "letterNames": { "Ь": "м'який знак" },
    "winPhraseTemplate": "Вітаю, {name}!"
  },
  "en": {
    "name": "English",
    "letters": ["A","B","C","D","E","F","G","H","I","J","K","L","M","N","O","P","Q","R","S","T","U","V","W","X","Y","Z"],
    "letterNames": {},
    "winPhraseTemplate": "Congratulations, {name}!"
  },
  "hr": {
    "name": "Hrvatski",
    "letters": ["A","B","C","Č","Ć","D","Dž","Đ","E","F","G","H","I","J","K","L","Lj","M","N","Nj","O","P","R","S","Š","T","U","V","Z","Ž"],
    "letterNames": {},
    "winPhraseTemplate": "Čestitam, {name}!"
  }
};
