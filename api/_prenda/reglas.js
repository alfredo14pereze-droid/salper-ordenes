// Reglas de operaciones por prenda (borrador del 31-dic-2026).
// Salieron de 32 hojas de operaciones guardadas; falta que producción las
// corrija. `siempre` = folios que llevan todas; `reglas` = si la prenda tiene
// ese rasgo, lleva esos folios. Los folios son los de prod_operaciones.
// Una prenda que no está aquí se propone solo con el catálogo.
export const REGLAS = {
  'PANTS': {
    siempre: [601, 602, 603, 622, 625, 626, 627, 624, 632],
    reglas: [
      { si: 'Encuarte en partes (lo normal en escolar)', folios: [640, 641, 643] },
      { si: 'Encuarte de una sola operación (quirúrgico, ULA)', folios: [623] },
      { si: 'Pierna con bastilla', folios: [630, 631] },
      { si: 'Pierna con puño', folios: [609, 610, 628] },
      { si: 'Pierna con elástico en el puño', folios: [650, 657] },
      { si: 'Costado liso, sin franja ni bies', folios: [615] },
      { si: 'Costado con bies o vivo delgado y bolsa', folios: [616, 644, 647] },
      { si: 'Costado con franja y bies y bolsa', folios: [618, 644, 647] },
      { si: 'Costado pespunteado', folios: [621] },
      { si: 'Bolsa de costado', folios: [604, 605, 633] },
      { si: 'Bolsa al frente con vivo (tipo Domus)', folios: [645, 646, 607] },
      { si: 'Bolsa trasera', folios: [639, 648, 649] },
      { si: 'Bolsas cargo', folios: [651, 652, 653] },
      { si: 'Agujeta o cordón en la cintura', folios: [654] },
      { si: 'Vivo con máquina de dos agujas', folios: [611] },
      { si: 'Rodillera', folios: [613] },
      { si: 'Delantero en 2 partes (tipo ULA)', folios: [655, 656] },
    ],
  },
  'CHAMARRA ESCOLAR': {
    siempre: [705, 706, 707, 761, 765, 767, 768, 774, 777],
    reglas: [
      { si: 'Cuello de solapa', folios: [701, 702, 703] },
      { si: 'Cuello tipo Vasco secundaria', folios: [701, 771, 781] },
      { si: 'Bolsa canguro', folios: [717, 718, 790] },
      { si: 'Bolsa de vivo', folios: [710, 711, 712] },
      { si: 'Bolsa lateral', folios: [712, 719, 720] },
      { si: 'Bolsa de vivo en máquina automática', folios: [793, 794, 795, 712, 720] },
      { si: 'Manga ranglan', folios: [758] },
      { si: 'Manga normal, con hombro', folios: [755, 757] },
      { si: 'Manga pespunteada', folios: [760] },
      { si: 'Hombro pespunteado', folios: [756] },
      { si: 'Manga ranglan con bies en la unión', folios: [787, 788] },
      { si: 'Cintura con bastilla', folios: [772, 784] },
      { si: 'Cintura con cuadro y pretina', folios: [709, 762] },
      { si: 'Cintura con pretina corrida', folios: [763, 796] },
      { si: 'Delantero tipo Domus (un corte de otro color)', folios: [721, 722] },
      { si: 'Delantero curvo con bies', folios: [723, 724] },
      { si: 'Dos vivos del lado derecho del delantero curvo', folios: [725] },
      { si: 'Delantero en 5 partes (Primo)', folios: [789] },
      { si: 'Cortes triangulares en frente, espalda y manga (UIM)', folios: [730, 731, 745, 746, 752] },
      { si: 'Delantero en 2 partes (ULA)', folios: [791, 792] },
      { si: 'Dos vivos a lo largo de la manga', folios: [748] },
      { si: 'Manga unida con bies', folios: [751] },
      { si: 'Franjas anchas en una manga (Vasco secundaria)', folios: [753, 754] },
      { si: 'Delantero fusionado', folios: [708] },
    ],
  },
  'POLO': {
    siempre: [301, 302, 303, 313, 320, 324, 337, 339, 341, 343, 344, 345, 347, 348, 355, 356, 357],
    reglas: [
      { si: 'Cuello de la misma tela', folios: [307, 310, 311, 312] },
      { si: 'Manga con puño', folios: [316, 318] },
      { si: 'Manga con bastilla, sin puño', folios: [340] },
      { si: 'Cintura con bastilla normal', folios: [349] },
      { si: 'Cintura con tira de otro color', folios: [326, 327, 328, 332, 333, 334] },
      { si: 'Ventanas a los lados (dama)', folios: [328, 334, 352, 353, 354] },
    ],
  },
  'PLAYERA': {
    siempre: [404, 405, 407, 408, 409, 410, 411, 412],
    reglas: [
      { si: 'Cuello redondo', folios: [401, 406] },
      { si: 'Playera con cuello V', folios: [402, 403, 406, 440, 443] },
      { si: 'Filipina', folios: [402, 403, 413, 440] },
      { si: 'Bolsas al frente', folios: [441, 442, 444] },
    ],
  },
  'CAMISA': {
    siempre: [101, 102, 103, 104, 106, 107, 108, 110, 112, 128, 129, 130, 137, 138, 144, 149, 153, 154, 156, 158, 159, 160, 176, 179, 180, 182, 183, 186],
    reglas: [
      { si: 'Bolsa', folios: [122, 123, 178] },
      { si: 'Aletilla izquierda pegada', folios: [126] },
      { si: 'Aletilla izquierda con costura sacada', folios: [127] },
      { si: 'Hombro, manga y bata pespunteados', folios: [145, 150, 155] },
    ],
  },
  'CHAMARRA DE TRABAJO': {
    siempre: [1001, 1002, 1003, 1005, 1006, 1007, 1008, 1009, 1010, 1011, 1023, 1024, 1025, 1028, 1030, 1032, 1033, 1037, 1038, 1067, 1068, 1069],
    reglas: [
      { si: 'Reflejante en frente, espalda y mangas', folios: [1017, 1018, 1019, 1020, 1021, 1022] },
    ],
  },
}
