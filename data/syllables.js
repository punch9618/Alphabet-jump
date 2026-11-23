// Syllable data, editable without touching any game logic.
// Plain data on `window` (not fetched as JSON) so the game also works when
// index.html is opened directly as a file, with no local server.
window.SYLLABLES = {
  "ru": {
    "direct": ["МА","ПА","БА","ТА","ДА","НА","ЛА","РА","СА","КА","ГА","ВА","ФА","ЖА","ША","ЗА","ХА","ЦА","ЧА","ЩА","МО","ПО","ЛО","НО","СО","КО","РО","ТО"],
    "reverse": ["АМ","АП","АТ","АН","АЛ","АР","АС","АК","АВ","АФ","АШ","АЗ","ОМ","ОН","ОЛ","ОР","ОС","ОК","УМ","УН","УС","УК"]
  },
  "uk": {
    "direct": ["МА","ПА","БА","ТА","ДА","НА","ЛА","РА","СА","КА","ГА","ВА","ФА","ЖА","ША","ЗА","ХА","ЦА","ЧА","ЩА","МО","ПО","ЛО","НО","СО","КО","РО","ТО"],
    "reverse": ["АМ","АП","АТ","АН","АЛ","АР","АС","АК","АВ","АФ","АШ","АЗ","ОМ","ОН","ОЛ","ОР","ОС","ОК","УМ","УН","УС","УК"]
  },
  "en": {
    "direct": ["BA","MA","PA","DA","TA","LA","SA","CA","GA","HA","FA","JA","NA","RA","VA","WA","BE","ME","SO","NO","GO","TO","DO","LO","MO","PO"],
    "reverse": ["AM","AT","AN","AP","AS","AB","AD","IT","IN","IS","UP","ON","OR","OX","US"]
  },
  "hr": {
    "direct": ["MA","PA","BA","TA","DA","NA","LA","RA","SA","KA","GA","VA","FA","ŽA","ŠA","ZA","HA","CA","ČA","ĆA","MO","PO","LO","NO","SO","KO","RO","TO"],
    "reverse": ["AM","AT","AN","AL","AR","AS","AK","AV","AF","AŠ","AZ","OM","ON","OL","OR","OS","OK","UM","UN","US","UK"]
  }
};
