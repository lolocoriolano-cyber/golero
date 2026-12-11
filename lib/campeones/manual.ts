/**
 * Listas de campeones tomadas de Wikipedia (en inglés), para las competiciones
 * en que Wikidata tiene huecos o errores. Cada lista lleva la dirección de la
 * página de donde salió. Si una competición está acá, scripts/campeones.ts usa
 * esta lista y no la de Wikidata.
 *
 * manual.json se armó leyendo las tablas de campeones de cada página
 * (temporada, campeón y el id de Wikidata del artículo del club, para
 * vincularlo con su equipo en Golero). Los equipos de reserva («River Plate
 * II») no se vinculan con el club, y los títulos de asociaciones disidentes de
 * la era amateur argentina (FAF, AAmF, LAF) llevan su aclaración.
 */
import type { ListaCampeones } from "./tipos";
import datos from "./manual.json";

export const MANUAL = datos as unknown as Record<string, ListaCampeones>;
