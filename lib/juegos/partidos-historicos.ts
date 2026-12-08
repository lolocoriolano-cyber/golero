/**
 * Partidos históricos para el minijuego de adivinar el resultado.
 *
 * ESTOS DATOS NO VIENEN DE LA API. Se transcribieron a mano desde fuentes
 * públicas (ver FUENTES abajo) y viven en su propia tabla, separados de los
 * partidos reales de las ligas, para que no se mezclen ni se dupliquen con
 * los que trae la API, que tienen otros identificadores.
 *
 * Reglas que se siguieron al cargarlos:
 * - El resultado es el del partido, no el de los penales. Un 1-1 que se
 *   definió por penales se guarda como 1-1 y los penales van en la nota.
 * - Si el partido se definió en el alargue, el resultado es el del alargue.
 * - No se inventó ninguna fecha. La mayoría de las fuentes dan el año y la
 *   sede pero no el día exacto, así que la fecha queda vacía y la pantalla
 *   muestra la competencia, la instancia y el año, que alcanzan de sobra
 *   para identificar el partido.
 * - Se omitieron los partidos cuya fuente era ambigua (por ejemplo la final
 *   de la Copa de Europa 1974, que fue con partido de desempate y la fuente
 *   no lo deja claro).
 *
 * Para agregar más: sumar líneas al bloque correspondiente respetando el
 * formato y correr `npx tsx scripts/revisar-historicos.ts`, que avisa si
 * algo quedó mal escrito o duplicado.
 */

export const FUENTES: Record<string, { nombre: string; url: string }> = {
  "rsssf-mundial": { nombre: "RSSSF — World Cup", url: "https://www.rsssf.org/tablesw/worldcup.html" },
  "rsssf-champions": { nombre: "RSSSF — European Cup / Champions League finals", url: "https://rsssf.org/ec/ec1stats.html" },
  "rsssf-euro": { nombre: "RSSSF — European Championship", url: "https://rsssf.org/tablese/eurochamp.html" },
  "rsssf-libertadores": { nombre: "RSSSF — Copa Libertadores de América", url: "https://rsssf.org/sacups/copalib.html" },
  "rsssf-mundial-2022": { nombre: "RSSSF — World Cup 2022", url: "https://rsssf.org/tables/2022f.html" },
  "rsssf-mundial-2018": { nombre: "RSSSF — World Cup 2018", url: "https://rsssf.org/tables/2018f.html" },
  "wikipedia-copa-america": { nombre: "Wikipedia — List of Copa América finals", url: "https://en.wikipedia.org/wiki/List_of_Copa_Am%C3%A9rica_finals" },
  "espn-mundial-2026": { nombre: "ESPN — Spain win the 2026 World Cup", url: "https://www.espn.com/soccer/story/_/id/49402253/world-cup-spain-win-lionel-messi-argentina-reaction-analysis-ferran-torres" },
};

export type PartidoHistorico = {
  anio: number;
  competicion: string;
  instancia: string;
  equipoA: string;
  golesA: number;
  golesB: number;
  equipoB: string;
  /** 1 fácil, 2 media, 3 difícil. */
  dificultad: number;
  sede: string | null;
  nota: string | null;
  fecha: string | null;
  fuente: string;
};

// anio|competicion|instancia|equipoA|golesA|golesB|equipoB|dificultad|sede|nota|fecha
const MUNDIAL = `
1930|Mundial|Final|Uruguay|4|2|Argentina|2|Montevideo||
1934|Mundial|Final|Italia|2|1|Checoslovaquia|3|Roma|Tras alargue|
1938|Mundial|Final|Italia|4|2|Hungría|3|París||
1950|Mundial|Final|Uruguay|2|1|Brasil|2|Río de Janeiro|El Maracanazo|
1954|Mundial|Final|Alemania Federal|3|2|Hungría|2|Berna||
1958|Mundial|Final|Brasil|5|2|Suecia|2|Solna||
1962|Mundial|Final|Brasil|3|1|Checoslovaquia|2|Santiago de Chile||
1966|Mundial|Final|Inglaterra|4|2|Alemania Federal|2|Londres|Tras alargue|
1970|Mundial|Final|Brasil|4|1|Italia|1|Ciudad de México||
1974|Mundial|Final|Alemania Federal|2|1|Países Bajos|2|Múnich||
1978|Mundial|Final|Argentina|3|1|Países Bajos|1|Buenos Aires|Tras alargue|
1982|Mundial|Final|Italia|3|1|Alemania Federal|2|Madrid||
1986|Mundial|Final|Argentina|3|2|Alemania Federal|1|Ciudad de México||
1990|Mundial|Final|Alemania Federal|1|0|Argentina|1|Roma||
1994|Mundial|Final|Brasil|0|0|Italia|1|Pasadena|Tras alargue. Brasil ganó 3-2 en penales|
1998|Mundial|Final|Francia|3|0|Brasil|1|Saint-Denis||
2002|Mundial|Final|Brasil|2|0|Alemania|1|Yokohama||
2006|Mundial|Final|Italia|1|1|Francia|1|Berlín|Tras alargue. Italia ganó 5-3 en penales|
2010|Mundial|Final|España|1|0|Países Bajos|1|Johannesburgo|Tras alargue|
2014|Mundial|Final|Alemania|1|0|Argentina|1|Río de Janeiro|Tras alargue|
2018|Mundial|Final|Francia|4|2|Croacia|1|Moscú||
2022|Mundial|Final|Argentina|3|3|Francia|1|Lusail|Tras alargue. Argentina ganó 4-2 en penales|
2026|Mundial|Final|España|1|0|Argentina|1|East Rutherford|Tras alargue|2026-07-19
`;

// Todos los partidos de dos mundiales, no solo las finales: fase de grupos
// incluida. Las finales de 2022 y 2018 no están acá porque ya figuran arriba.
const MUNDIAL_2022 = `
2022|Mundial|Grupo A|Catar|0|2|Ecuador|3|||2022-11-20
2022|Mundial|Grupo A|Senegal|0|2|Países Bajos|3|||2022-11-21
2022|Mundial|Grupo A|Catar|1|3|Senegal|3|||2022-11-25
2022|Mundial|Grupo A|Países Bajos|1|1|Ecuador|3|||2022-11-25
2022|Mundial|Grupo A|Ecuador|1|2|Senegal|3|||2022-11-29
2022|Mundial|Grupo A|Catar|0|2|Países Bajos|3|||2022-11-29
2022|Mundial|Grupo B|Inglaterra|6|2|Irán|3|||2022-11-21
2022|Mundial|Grupo B|Estados Unidos|1|1|Gales|3|||2022-11-21
2022|Mundial|Grupo B|Gales|0|2|Irán|3|||2022-11-25
2022|Mundial|Grupo B|Inglaterra|0|0|Estados Unidos|3|||2022-11-25
2022|Mundial|Grupo B|Gales|0|3|Inglaterra|3|||2022-11-29
2022|Mundial|Grupo B|Irán|0|1|Estados Unidos|3|||2022-11-29
2022|Mundial|Grupo C|Argentina|1|2|Arabia Saudita|2|||2022-11-22
2022|Mundial|Grupo C|México|0|0|Polonia|3|||2022-11-22
2022|Mundial|Grupo C|Polonia|2|0|Arabia Saudita|3|||2022-11-26
2022|Mundial|Grupo C|Argentina|2|0|México|3|||2022-11-26
2022|Mundial|Grupo C|Polonia|0|2|Argentina|3|||2022-11-30
2022|Mundial|Grupo C|Arabia Saudita|1|2|México|3|||2022-11-30
2022|Mundial|Grupo D|Dinamarca|0|0|Túnez|3|||2022-11-22
2022|Mundial|Grupo D|Francia|4|1|Australia|3|||2022-11-22
2022|Mundial|Grupo D|Túnez|0|1|Australia|3|||2022-11-26
2022|Mundial|Grupo D|Francia|2|1|Dinamarca|3|||2022-11-26
2022|Mundial|Grupo D|Australia|1|0|Dinamarca|3|||2022-11-30
2022|Mundial|Grupo D|Túnez|1|0|Francia|3|||2022-11-30
2022|Mundial|Grupo E|Alemania|1|2|Japón|2|||2022-11-23
2022|Mundial|Grupo E|España|7|0|Costa Rica|2|||2022-11-23
2022|Mundial|Grupo E|Japón|0|1|Costa Rica|3|||2022-11-27
2022|Mundial|Grupo E|España|1|1|Alemania|3|||2022-11-27
2022|Mundial|Grupo E|Japón|2|1|España|3|||2022-12-01
2022|Mundial|Grupo E|Costa Rica|2|4|Alemania|3|||2022-12-01
2022|Mundial|Grupo F|Marruecos|0|0|Croacia|3|||2022-11-23
2022|Mundial|Grupo F|Bélgica|1|0|Canadá|3|||2022-11-23
2022|Mundial|Grupo F|Bélgica|0|2|Marruecos|3|||2022-11-27
2022|Mundial|Grupo F|Croacia|4|1|Canadá|3|||2022-11-27
2022|Mundial|Grupo F|Croacia|0|0|Bélgica|3|||2022-12-01
2022|Mundial|Grupo F|Canadá|1|2|Marruecos|3|||2022-12-01
2022|Mundial|Grupo G|Suiza|1|0|Camerún|3|||2022-11-24
2022|Mundial|Grupo G|Brasil|2|0|Serbia|3|||2022-11-24
2022|Mundial|Grupo G|Camerún|3|3|Serbia|3|||2022-11-28
2022|Mundial|Grupo G|Brasil|1|0|Suiza|3|||2022-11-28
2022|Mundial|Grupo G|Serbia|2|3|Suiza|3|||2022-12-02
2022|Mundial|Grupo G|Camerún|1|0|Brasil|3|||2022-12-02
2022|Mundial|Grupo H|Uruguay|0|0|Corea del Sur|3|||2022-11-24
2022|Mundial|Grupo H|Portugal|3|2|Ghana|3|||2022-11-24
2022|Mundial|Grupo H|Corea del Sur|2|3|Ghana|3|||2022-11-28
2022|Mundial|Grupo H|Portugal|2|0|Uruguay|3|||2022-11-28
2022|Mundial|Grupo H|Ghana|0|2|Uruguay|3|||2022-12-02
2022|Mundial|Grupo H|Corea del Sur|2|1|Portugal|3|||2022-12-02
2022|Mundial|Octavos de final|Países Bajos|3|1|Estados Unidos|2|||2022-12-03
2022|Mundial|Octavos de final|Argentina|2|1|Australia|2|||2022-12-03
2022|Mundial|Octavos de final|Francia|3|1|Polonia|2|||2022-12-04
2022|Mundial|Octavos de final|Inglaterra|3|0|Senegal|2|||2022-12-04
2022|Mundial|Octavos de final|Japón|1|1|Croacia|2||Tras alargue. Croacia ganó 3-1 en penales|2022-12-05
2022|Mundial|Octavos de final|Brasil|4|1|Corea del Sur|2|||2022-12-05
2022|Mundial|Octavos de final|Marruecos|0|0|España|2||Tras alargue. Marruecos ganó 3-0 en penales|2022-12-06
2022|Mundial|Octavos de final|Portugal|6|1|Suiza|2|||2022-12-06
2022|Mundial|Cuartos de final|Croacia|1|1|Brasil|2||Tras alargue. Croacia ganó 4-2 en penales|2022-12-09
2022|Mundial|Cuartos de final|Países Bajos|2|2|Argentina|2||Tras alargue. Argentina ganó 4-3 en penales|2022-12-09
2022|Mundial|Cuartos de final|Marruecos|1|0|Portugal|2|||2022-12-10
2022|Mundial|Cuartos de final|Inglaterra|1|2|Francia|2|||2022-12-10
2022|Mundial|Semifinal|Argentina|3|0|Croacia|2|||2022-12-13
2022|Mundial|Semifinal|Francia|2|0|Marruecos|2|||2022-12-14
2022|Mundial|Tercer puesto|Croacia|2|1|Marruecos|2|||2022-12-17
`;

const MUNDIAL_2018 = `
2018|Mundial|Grupo A|Rusia|5|0|Arabia Saudita|3|Moscú||2018-06-14
2018|Mundial|Grupo A|Egipto|0|1|Uruguay|3|Ekaterimburgo||2018-06-15
2018|Mundial|Grupo A|Rusia|3|1|Egipto|3|San Petersburgo||2018-06-19
2018|Mundial|Grupo A|Uruguay|1|0|Arabia Saudita|3|Rostov del Don||2018-06-20
2018|Mundial|Grupo A|Arabia Saudita|2|1|Egipto|3|Volgogrado||2018-06-25
2018|Mundial|Grupo A|Rusia|0|3|Uruguay|3|Samara||2018-06-25
2018|Mundial|Grupo B|Marruecos|0|1|Irán|3|San Petersburgo||2018-06-15
2018|Mundial|Grupo B|Portugal|3|3|España|2|Sochi||2018-06-15
2018|Mundial|Grupo B|Portugal|1|0|Marruecos|3|Moscú||2018-06-20
2018|Mundial|Grupo B|Irán|0|1|España|3|Kazán||2018-06-20
2018|Mundial|Grupo B|Irán|1|1|Portugal|3|Saransk||2018-06-25
2018|Mundial|Grupo B|España|2|2|Marruecos|3|Kaliningrado||2018-06-25
2018|Mundial|Grupo C|Francia|2|1|Australia|3|Kazán||2018-06-16
2018|Mundial|Grupo C|Perú|0|1|Dinamarca|3|Saransk||2018-06-16
2018|Mundial|Grupo C|Dinamarca|1|1|Australia|3|Samara||2018-06-21
2018|Mundial|Grupo C|Francia|1|0|Perú|3|Ekaterimburgo||2018-06-21
2018|Mundial|Grupo C|Australia|0|2|Perú|3|Sochi||2018-06-26
2018|Mundial|Grupo C|Dinamarca|0|0|Francia|3|Moscú||2018-06-26
2018|Mundial|Grupo D|Argentina|1|1|Islandia|3|Moscú||2018-06-16
2018|Mundial|Grupo D|Croacia|2|0|Nigeria|3|Kaliningrado||2018-06-16
2018|Mundial|Grupo D|Argentina|0|3|Croacia|2|Nizhni Nóvgorod||2018-06-21
2018|Mundial|Grupo D|Nigeria|2|0|Islandia|3|Volgogrado||2018-06-22
2018|Mundial|Grupo D|Islandia|1|2|Croacia|3|Rostov del Don||2018-06-26
2018|Mundial|Grupo D|Nigeria|1|2|Argentina|3|San Petersburgo||2018-06-26
2018|Mundial|Grupo E|Costa Rica|0|1|Serbia|3|Samara||2018-06-17
2018|Mundial|Grupo E|Brasil|1|1|Suiza|3|Rostov del Don||2018-06-17
2018|Mundial|Grupo E|Brasil|2|0|Costa Rica|3|San Petersburgo||2018-06-22
2018|Mundial|Grupo E|Serbia|1|2|Suiza|3|Kaliningrado||2018-06-22
2018|Mundial|Grupo E|Serbia|0|2|Brasil|3|Moscú||2018-06-27
2018|Mundial|Grupo E|Suiza|2|2|Costa Rica|3|Nizhni Nóvgorod||2018-06-27
2018|Mundial|Grupo F|Alemania|0|1|México|2|Moscú||2018-06-17
2018|Mundial|Grupo F|Suecia|1|0|Corea del Sur|3|Nizhni Nóvgorod||2018-06-18
2018|Mundial|Grupo F|Corea del Sur|1|2|México|3|Rostov del Don||2018-06-23
2018|Mundial|Grupo F|Alemania|2|1|Suecia|3|Sochi||2018-06-23
2018|Mundial|Grupo F|Corea del Sur|2|0|Alemania|2|Kazán||2018-06-27
2018|Mundial|Grupo F|México|0|3|Suecia|3|Ekaterimburgo||2018-06-27
2018|Mundial|Grupo G|Bélgica|3|0|Panamá|3|Sochi||2018-06-18
2018|Mundial|Grupo G|Túnez|1|2|Inglaterra|3|Volgogrado||2018-06-18
2018|Mundial|Grupo G|Bélgica|5|2|Túnez|3|Moscú||2018-06-23
2018|Mundial|Grupo G|Inglaterra|6|1|Panamá|3|Nizhni Nóvgorod||2018-06-24
2018|Mundial|Grupo G|Inglaterra|0|1|Bélgica|3|Kaliningrado||2018-06-28
2018|Mundial|Grupo G|Panamá|1|2|Túnez|3|Saransk||2018-06-28
2018|Mundial|Grupo H|Colombia|1|2|Japón|3|Saransk||2018-06-19
2018|Mundial|Grupo H|Polonia|1|2|Senegal|3|Moscú||2018-06-19
2018|Mundial|Grupo H|Japón|2|2|Senegal|3|Ekaterimburgo||2018-06-24
2018|Mundial|Grupo H|Polonia|0|3|Colombia|3|Kazán||2018-06-24
2018|Mundial|Grupo H|Japón|0|1|Polonia|3|Volgogrado||2018-06-28
2018|Mundial|Grupo H|Senegal|0|1|Colombia|3|Samara||2018-06-28
2018|Mundial|Octavos de final|Francia|4|3|Argentina|2|Kazán||2018-06-30
2018|Mundial|Octavos de final|Uruguay|2|1|Portugal|2|Sochi||2018-06-30
2018|Mundial|Octavos de final|Rusia|1|1|España|2|Moscú|Tras alargue. Rusia ganó 4-3 en penales|2018-07-01
2018|Mundial|Octavos de final|Croacia|1|1|Dinamarca|2|Nizhni Nóvgorod|Tras alargue. Croacia ganó 3-2 en penales|2018-07-01
2018|Mundial|Octavos de final|Brasil|2|0|México|2|Samara||2018-07-02
2018|Mundial|Octavos de final|Bélgica|3|2|Japón|2|Rostov del Don||2018-07-02
2018|Mundial|Octavos de final|Suecia|1|0|Suiza|2|San Petersburgo||2018-07-03
2018|Mundial|Octavos de final|Colombia|1|1|Inglaterra|2|Moscú|Tras alargue. Inglaterra ganó 4-3 en penales|2018-07-03
2018|Mundial|Cuartos de final|Uruguay|0|2|Francia|2|Nizhni Nóvgorod||2018-07-06
2018|Mundial|Cuartos de final|Brasil|1|2|Bélgica|2|Kazán||2018-07-06
2018|Mundial|Cuartos de final|Suecia|0|2|Inglaterra|2|Samara||2018-07-07
2018|Mundial|Cuartos de final|Rusia|2|2|Croacia|2|Sochi|Tras alargue. Croacia ganó 4-3 en penales|2018-07-07
2018|Mundial|Semifinal|Francia|1|0|Bélgica|2|San Petersburgo||2018-07-10
2018|Mundial|Semifinal|Croacia|2|1|Inglaterra|2|Moscú|Tras alargue|2018-07-11
2018|Mundial|Tercer puesto|Bélgica|2|0|Inglaterra|2|San Petersburgo||2018-07-14
`;

const EUROCOPA = `
1960|Eurocopa|Final|Unión Soviética|2|1|Yugoslavia|3|París|Tras alargue|
1964|Eurocopa|Final|España|2|1|Unión Soviética|3|Madrid||
1968|Eurocopa|Final|Italia|1|1|Yugoslavia|3|Roma|Tras alargue. Hubo partido de desempate|
1968|Eurocopa|Final (desempate)|Italia|2|0|Yugoslavia|3|Roma||
1972|Eurocopa|Final|Alemania Federal|3|0|Unión Soviética|3|Bruselas||
1976|Eurocopa|Final|Checoslovaquia|2|2|Alemania Federal|2|Belgrado|Checoslovaquia ganó 5-3 en penales|
1980|Eurocopa|Final|Alemania Federal|2|1|Bélgica|3|Roma||
1984|Eurocopa|Final|Francia|2|0|España|2|París||
1988|Eurocopa|Final|Países Bajos|2|0|Unión Soviética|2|Múnich||
1992|Eurocopa|Final|Dinamarca|2|0|Alemania|2|Gotemburgo||
1996|Eurocopa|Final|Alemania|2|1|República Checa|2|Londres|Gol de oro en el alargue|
2000|Eurocopa|Final|Francia|2|1|Italia|2|Róterdam|Gol de oro en el alargue|
2004|Eurocopa|Final|Grecia|1|0|Portugal|1|Lisboa||
2008|Eurocopa|Final|España|1|0|Alemania|1|Viena||
2012|Eurocopa|Final|España|4|0|Italia|1|Kiev||
2021|Eurocopa|Final|Italia|1|1|Inglaterra|1|Londres|Tras alargue. Italia ganó 3-2 en penales|
2024|Eurocopa|Final|España|2|1|Inglaterra|1|Berlín||
`;

const CHAMPIONS = `
1956|Copa de Europa|Final|Real Madrid|4|3|Stade de Reims|3|París||
1957|Copa de Europa|Final|Real Madrid|2|0|Fiorentina|3|Madrid||
1958|Copa de Europa|Final|Real Madrid|3|2|Milan|3|Bruselas|Tras alargue|
1959|Copa de Europa|Final|Real Madrid|2|0|Stade de Reims|3|Stuttgart||
1960|Copa de Europa|Final|Real Madrid|7|3|Eintracht Frankfurt|2|Glasgow||
1961|Copa de Europa|Final|Benfica|3|2|Barcelona|3|Berna||
1962|Copa de Europa|Final|Benfica|5|3|Real Madrid|3|Ámsterdam||
1963|Copa de Europa|Final|Milan|2|1|Benfica|3|Londres||
1964|Copa de Europa|Final|Inter|3|1|Real Madrid|3|Viena||
1965|Copa de Europa|Final|Inter|1|0|Benfica|3|Milán||
1966|Copa de Europa|Final|Real Madrid|2|1|Partizan|3|Bruselas||
1967|Copa de Europa|Final|Celtic|2|1|Inter|3|Lisboa||
1968|Copa de Europa|Final|Manchester United|4|1|Benfica|3|Londres|Tras alargue|
1969|Copa de Europa|Final|Milan|4|1|Ajax|3|Madrid||
1970|Copa de Europa|Final|Feyenoord|2|1|Celtic|3|Milán|Tras alargue|
1971|Copa de Europa|Final|Ajax|2|0|Panathinaikos|3|Londres||
1972|Copa de Europa|Final|Ajax|2|0|Inter|3|Róterdam||
1973|Copa de Europa|Final|Ajax|1|0|Juventus|3|Belgrado||
1975|Copa de Europa|Final|Bayern Múnich|2|0|Leeds|3|París||
1976|Copa de Europa|Final|Bayern Múnich|1|0|Saint-Étienne|3|Glasgow||
1977|Copa de Europa|Final|Liverpool|3|1|Borussia Mönchengladbach|3|Roma||
1978|Copa de Europa|Final|Liverpool|1|0|Brujas|3|Londres||
1979|Copa de Europa|Final|Nottingham Forest|1|0|Malmö|3|Múnich||
1980|Copa de Europa|Final|Nottingham Forest|1|0|Hamburgo|3|Madrid||
1981|Copa de Europa|Final|Liverpool|1|0|Real Madrid|2|París||
1982|Copa de Europa|Final|Aston Villa|1|0|Bayern Múnich|3|Róterdam||
1983|Copa de Europa|Final|Hamburgo|1|0|Juventus|3|Atenas||
1984|Copa de Europa|Final|Liverpool|1|1|Roma|2|Roma|Liverpool ganó en penales|
1985|Copa de Europa|Final|Juventus|1|0|Liverpool|2|Bruselas|La tragedia de Heysel|
1986|Copa de Europa|Final|Steaua de Bucarest|0|0|Barcelona|2|Sevilla|Steaua ganó en penales|
1987|Copa de Europa|Final|Porto|2|1|Bayern Múnich|3|Viena||
1988|Copa de Europa|Final|PSV|0|0|Benfica|3|Stuttgart|PSV ganó en penales|
1989|Copa de Europa|Final|Milan|4|0|Steaua de Bucarest|2|Barcelona||
1990|Copa de Europa|Final|Milan|1|0|Benfica|2|Viena||
1991|Copa de Europa|Final|Estrella Roja|0|0|Olympique de Marsella|2|Bari|Estrella Roja ganó en penales|
1992|Copa de Europa|Final|Barcelona|1|0|Sampdoria|2|Londres|Tras alargue|
1993|Champions League|Final|Olympique de Marsella|1|0|Milan|2|Múnich||
1994|Champions League|Final|Milan|4|0|Barcelona|2|Atenas||
1995|Champions League|Final|Ajax|1|0|Milan|2|Viena||
1996|Champions League|Final|Juventus|1|1|Ajax|2|Roma|Juventus ganó en penales|
1997|Champions League|Final|Borussia Dortmund|3|1|Juventus|2|Múnich||
1998|Champions League|Final|Real Madrid|1|0|Juventus|2|Ámsterdam||
1999|Champions League|Final|Manchester United|2|1|Bayern Múnich|1|Barcelona|Dos goles en el descuento|
2000|Champions League|Final|Real Madrid|3|0|Valencia|2|Saint-Denis||
2001|Champions League|Final|Bayern Múnich|1|1|Valencia|2|Milán|Bayern ganó en penales|
2002|Champions League|Final|Real Madrid|2|1|Bayer Leverkusen|1|Glasgow|La volea de Zidane|
2003|Champions League|Final|Milan|0|0|Juventus|2|Mánchester|Milan ganó en penales|
2004|Champions League|Final|Porto|3|0|Mónaco|2|Gelsenkirchen||
2005|Champions League|Final|Liverpool|3|3|Milan|1|Estambul|Liverpool ganó en penales|
2006|Champions League|Final|Barcelona|2|1|Arsenal|2|Saint-Denis||
2007|Champions League|Final|Milan|2|1|Liverpool|2|Atenas||
2008|Champions League|Final|Manchester United|1|1|Chelsea|2|Moscú|United ganó en penales|
2009|Champions League|Final|Barcelona|2|0|Manchester United|1|Roma||
2010|Champions League|Final|Inter|2|0|Bayern Múnich|2|Madrid||
2011|Champions League|Final|Barcelona|3|1|Manchester United|1|Londres||
2012|Champions League|Final|Chelsea|1|1|Bayern Múnich|1|Múnich|Chelsea ganó en penales|
2013|Champions League|Final|Bayern Múnich|2|1|Borussia Dortmund|2|Londres||
2014|Champions League|Final|Real Madrid|4|1|Atlético de Madrid|1|Lisboa|Tras alargue. La Décima|
2015|Champions League|Final|Barcelona|3|1|Juventus|1|Berlín||
2016|Champions League|Final|Real Madrid|1|1|Atlético de Madrid|1|Milán|Real Madrid ganó en penales|
2017|Champions League|Final|Real Madrid|4|1|Juventus|1|Cardiff||
2018|Champions League|Final|Real Madrid|3|1|Liverpool|1|Kiev||
2019|Champions League|Final|Liverpool|2|0|Tottenham|1|Madrid||
2020|Champions League|Final|Bayern Múnich|1|0|PSG|1|Lisboa||
2021|Champions League|Final|Chelsea|1|0|Manchester City|1|Oporto||
2022|Champions League|Final|Real Madrid|1|0|Liverpool|1|Saint-Denis||
2023|Champions League|Final|Manchester City|1|0|Inter|1|Estambul||
2024|Champions League|Final|Real Madrid|2|0|Borussia Dortmund|1|Londres||
2025|Champions League|Final|PSG|5|0|Inter|1|Múnich||
2026|Champions League|Final|PSG|1|1|Arsenal|1||PSG ganó en penales|
`;

const COPA_AMERICA = `
1987|Copa América|Final|Uruguay|1|0|Chile|3|Buenos Aires||
1993|Copa América|Final|Argentina|2|1|México|2|Guayaquil||
1995|Copa América|Final|Uruguay|1|1|Brasil|2|Montevideo|Uruguay ganó 5-3 en penales|
1997|Copa América|Final|Brasil|3|1|Bolivia|2|La Paz||
1999|Copa América|Final|Brasil|3|0|Uruguay|2|Asunción||
2001|Copa América|Final|Colombia|1|0|México|2|Bogotá||
2004|Copa América|Final|Brasil|2|2|Argentina|2|Lima|Brasil ganó 4-2 en penales|
2007|Copa América|Final|Brasil|3|0|Argentina|2|Maracaibo||
2011|Copa América|Final|Uruguay|3|0|Paraguay|2|Buenos Aires||
2015|Copa América|Final|Chile|0|0|Argentina|1|Santiago de Chile|Tras alargue. Chile ganó 4-1 en penales|
2016|Copa América|Final|Chile|0|0|Argentina|1|East Rutherford|Tras alargue. Chile ganó 4-2 en penales|
2019|Copa América|Final|Brasil|3|1|Perú|2|Río de Janeiro||
2021|Copa América|Final|Argentina|1|0|Brasil|1|Río de Janeiro||
2024|Copa América|Final|Argentina|1|0|Colombia|1|Miami Gardens|Tras alargue|
`;

// Las finales a dos partidos se guardan como dos partidos distintos, que es
// lo que fueron. El orden de los equipos es el de la fuente: primero el local.
const LIBERTADORES = `
2000|Copa Libertadores|Final (ida)|Boca Juniors|2|2|Palmeiras|2|Buenos Aires||
2000|Copa Libertadores|Final (vuelta)|Palmeiras|0|0|Boca Juniors|2|San Pablo|Boca ganó 4-2 en penales|
2001|Copa Libertadores|Final (ida)|Cruz Azul|0|1|Boca Juniors|3|Ciudad de México||
2001|Copa Libertadores|Final (vuelta)|Boca Juniors|0|1|Cruz Azul|3|Buenos Aires|Boca ganó 3-1 en penales|
2002|Copa Libertadores|Final (ida)|Olimpia|0|1|São Caetano|3|Asunción||
2002|Copa Libertadores|Final (vuelta)|São Caetano|1|2|Olimpia|3|São Caetano|Olimpia ganó 4-2 en penales|
2003|Copa Libertadores|Final (ida)|Boca Juniors|2|0|Santos|2|Buenos Aires||
2003|Copa Libertadores|Final (vuelta)|Santos|1|3|Boca Juniors|2|San Pablo||
2004|Copa Libertadores|Final (ida)|Boca Juniors|0|0|Once Caldas|3|Buenos Aires||
2004|Copa Libertadores|Final (vuelta)|Once Caldas|1|1|Boca Juniors|3|Manizales|Once Caldas ganó 2-0 en penales|
2005|Copa Libertadores|Final (ida)|Atlético Paranaense|1|1|San Pablo|3|Curitiba||
2005|Copa Libertadores|Final (vuelta)|San Pablo|4|0|Atlético Paranaense|3|San Pablo||
2006|Copa Libertadores|Final (ida)|San Pablo|1|2|Internacional|3|San Pablo||
2006|Copa Libertadores|Final (vuelta)|Internacional|2|2|San Pablo|3|Porto Alegre||
2007|Copa Libertadores|Final (ida)|Boca Juniors|3|0|Grêmio|2|Buenos Aires||
2007|Copa Libertadores|Final (vuelta)|Grêmio|0|2|Boca Juniors|2|Porto Alegre||
2008|Copa Libertadores|Final (ida)|LDU de Quito|4|2|Fluminense|3|Quito||
2008|Copa Libertadores|Final (vuelta)|Fluminense|3|1|LDU de Quito|3|Río de Janeiro|LDU ganó 3-1 en penales|
2009|Copa Libertadores|Final (ida)|Estudiantes|0|0|Cruzeiro|3|La Plata||
2009|Copa Libertadores|Final (vuelta)|Cruzeiro|1|2|Estudiantes|2|Belo Horizonte||
2010|Copa Libertadores|Final (ida)|Guadalajara|1|2|Internacional|3|Guadalajara||
2010|Copa Libertadores|Final (vuelta)|Internacional|3|2|Guadalajara|3|Porto Alegre||
2011|Copa Libertadores|Final (ida)|Peñarol|0|0|Santos|3|Montevideo||
2011|Copa Libertadores|Final (vuelta)|Santos|2|1|Peñarol|3|San Pablo||
2012|Copa Libertadores|Final (ida)|Boca Juniors|1|1|Corinthians|2|Buenos Aires||
2012|Copa Libertadores|Final (vuelta)|Corinthians|2|0|Boca Juniors|2|San Pablo||
2013|Copa Libertadores|Final (ida)|Olimpia|2|0|Atlético Mineiro|3|Asunción||
2013|Copa Libertadores|Final (vuelta)|Atlético Mineiro|2|0|Olimpia|3|Belo Horizonte|Mineiro ganó 4-3 en penales|
2014|Copa Libertadores|Final (ida)|Nacional de Asunción|1|1|San Lorenzo|3|Asunción||
2014|Copa Libertadores|Final (vuelta)|San Lorenzo|1|0|Nacional de Asunción|2|Buenos Aires||
2015|Copa Libertadores|Final (ida)|Tigres|0|0|River Plate|2|Monterrey||
2015|Copa Libertadores|Final (vuelta)|River Plate|3|0|Tigres|2|Buenos Aires||
2016|Copa Libertadores|Final (ida)|Independiente del Valle|1|1|Atlético Nacional|3|Quito||
2016|Copa Libertadores|Final (vuelta)|Atlético Nacional|1|0|Independiente del Valle|3|Medellín||
2017|Copa Libertadores|Final (ida)|Grêmio|1|0|Lanús|3|Porto Alegre||
2017|Copa Libertadores|Final (vuelta)|Lanús|1|2|Grêmio|3|Lanús||
2018|Copa Libertadores|Final (ida)|Boca Juniors|2|2|River Plate|1|Buenos Aires||
2018|Copa Libertadores|Final (vuelta)|River Plate|3|1|Boca Juniors|1|Madrid|Tras alargue. Se jugó en Madrid|
2019|Copa Libertadores|Final|Flamengo|2|1|River Plate|1|Lima||
2020|Copa Libertadores|Final|Palmeiras|1|0|Santos|2|Río de Janeiro||
2021|Copa Libertadores|Final|Palmeiras|2|1|Flamengo|2|Montevideo|Tras alargue|
2022|Copa Libertadores|Final|Flamengo|1|0|Athletico Paranaense|2|Guayaquil||
2023|Copa Libertadores|Final|Fluminense|2|1|Boca Juniors|1|Río de Janeiro|Tras alargue|
2024|Copa Libertadores|Final|Botafogo|3|1|Atlético Mineiro|2|Buenos Aires||
2025|Copa Libertadores|Final|Flamengo|1|0|Palmeiras|1|Lima||
2026|Copa Libertadores|Final|Palmeiras|1|0|Estudiantes|1|Montevideo||
`;

const BLOQUES: Array<[string, string]> = [
  [MUNDIAL, "rsssf-mundial"],
  [MUNDIAL_2022, "rsssf-mundial-2022"],
  [MUNDIAL_2018, "rsssf-mundial-2018"],
  [EUROCOPA, "rsssf-euro"],
  [CHAMPIONS, "rsssf-champions"],
  [COPA_AMERICA, "wikipedia-copa-america"],
  [LIBERTADORES, "rsssf-libertadores"],
];

function leer(bloque: string, fuente: string): PartidoHistorico[] {
  return bloque
    .split("\n")
    .map((l) => l.trim())
    .filter(Boolean)
    .map((linea) => {
      const c = linea.split("|");
      if (c.length !== 11) throw new Error(`Línea con ${c.length} campos en vez de 11: ${linea}`);
      const [anio, competicion, instancia, equipoA, golesA, golesB, equipoB, dificultad, sede, nota, fecha] = c;
      return {
        anio: Number(anio),
        competicion,
        instancia,
        equipoA,
        golesA: Number(golesA),
        golesB: Number(golesB),
        equipoB,
        dificultad: Number(dificultad),
        sede: sede || null,
        nota: nota || null,
        fecha: fecha || null,
        fuente,
      };
    });
}

export const partidosHistoricos: PartidoHistorico[] = BLOQUES.flatMap(([b, f]) => leer(b, f));

/** Clave estable de un partido, para no cargarlo dos veces. */
export function claveDe(p: PartidoHistorico): string {
  return `${p.anio}|${p.competicion}|${p.instancia}|${p.equipoA}|${p.equipoB}`;
}
