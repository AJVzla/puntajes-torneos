import { describe, expect, it } from "vitest";
import {
  clubSeasonLabels,
  displayNameFromTitle,
  extractClubSquad,
  extractFinalLineups,
  innerTables,
  isSeasonOf,
  plausibleSource,
  libertadoresFinalsPages,
  extractNationalSquad,
  findTemplates,
  nationalSquadPages,
  parseBirthDate,
  parseNameField,
  sections,
  stripNoise,
  wikipediaSeasonLabel,
} from "./squads";

const EURO_PAGE = `
== Group B ==
=== Spain ===
Manager: [[Luis de la Fuente]]<ref>{{cite web|title=Lista|url=http://x}}</ref>
{{nat fs g start}}
{{nat fs g player|no=1|pos=GK|name=[[Unai Simón]]|age={{birth date and age2|2024|6|14|1997|6|11}}|caps=45|club=[[Athletic Bilbao]]|clubnat=ESP}}
{{nat fs g player|no=7|pos=FW|name=[[Álvaro Morata]] ([[Captain (association football)|captain]])|age={{birth date and age2|2024|6|14|1992|10|23}}|club=[[Atlético Madrid]]}}
{{nat fs g player|no=16|pos=MF|name=[[Rodri (footballer)|Rodri]]|age={{birth date and age2|2024|6|14|1996|6|22}}}}
{{nat fs g player|no=26|pos=MF|name={{sortname|Pedro|González López|Pedri}}|age={{birth date and age2|2024|6|14|2002|11|25}}}}
<!-- {{nat fs g player|no=99|name=[[Comentado]]}} -->
{{nat fs end}}

=== Italy ===
{{nat fs g player|no=1|pos=GK|name=[[Gianluigi Donnarumma]]}}
`;

const SEASON_PAGE = `
==Players==
===First-team squad===
{{Fs start}}
{{Fs player|no=1|nat=BEL|pos=GK|name=[[Thibaut Courtois]]}}
{{Fs player|no=7|nat=BRA|pos=FW|name=[[Vinícius Júnior]]}}
{{Fs player|no=30|nat=ESP|pos=MF|name=Juan Pérez}}
{{Fs end}}
===Out on loan===
{{Fs player|no=—|nat=ESP|pos=FW|name=[[Prestado Uno]]}}
==Transfers==
===In===
{{Fs player|no=—|nat=ENG|pos=MF|name=[[Fichaje Out]]}}
`;

describe("findTemplates", () => {
  it("lee parámetros sin cortar links ni plantillas anidadas", () => {
    const [t] = findTemplates("{{Fs player|no=1|name=[[A|B]]|age={{x|1|2}}|pos}}");
    expect(t.name).toBe("fs player");
    expect(t.params).toMatchObject({ no: "1", name: "[[A|B]]", age: "{{x|1|2}}" });
    expect(t.positional).toEqual(["pos"]);
  });
});

describe("sections", () => {
  it("arma la ruta de títulos", () => {
    const secs = sections(SEASON_PAGE);
    expect(secs.map((s) => s.path.join(" > "))).toEqual([
      "Players",
      "Players > First-team squad",
      "Players > Out on loan",
      "Transfers",
      "Transfers > In",
    ]);
  });
});

describe("parseNameField", () => {
  it.each([
    ["[[Unai Simón]]", { name: "Unai Simón", link: "Unai Simón" }],
    ["[[Rodri (footballer)|Rodri]]", { name: "Rodri", link: "Rodri (footballer)" }],
    ["[[Álvaro Morata]] ([[Captain|captain]])", { name: "Álvaro Morata", link: "Álvaro Morata" }],
    ["{{sortname|Pedro|González López|Pedri}}", { name: "Pedro González López", link: "Pedri" }],
    ["{{sortname|Juan|Pérez|dab=footballer}}", { name: "Juan Pérez", link: "Juan Pérez (footballer)" }],
    ["{{sortname|Juan|Pérez|nolink=1}}", { name: "Juan Pérez", link: null }],
    ["Juan Pérez (c)", { name: "Juan Pérez", link: null }],
    ["[[pelé|Pelé]]", { name: "Pelé", link: "Pelé" }],
  ])("%s", (value, expected) => {
    expect(parseNameField(value)).toEqual(expected);
  });
});

describe("parseBirthDate", () => {
  it.each([
    ["{{birth date and age2|2024|6|14|1997|6|11}}", "1997-06-11"],
    ["{{Birth date and age|1940|10|23|df=y}}", "1940-10-23"],
    ["{{birth date|1940|10|23}}", "1940-10-23"],
    ["{{birth date|1928|0|0}}", null],
    ["24", null],
  ])("%s", (value, expected) => {
    expect(parseBirthDate(value)).toBe(expected);
  });
});

describe("extractNationalSquad", () => {
  it("toma solo la sección del campeón, sin comentarios ni referencias", () => {
    const squad = extractNationalSquad(EURO_PAGE, ["Spain"]);
    expect(squad?.map((p) => p.link)).toEqual(["Unai Simón", "Álvaro Morata", "Rodri (footballer)", "Pedri"]);
    expect(squad?.[0]).toEqual({ name: "Unai Simón", link: "Unai Simón", birth: "1997-06-11", nat: null });
  });

  it("acepta otro nombre del país y devuelve null si no está", () => {
    expect(extractNationalSquad("=== West Germany ===\n{{nat fs player|name=[[Gerd Müller]]}}", ["Germany", "West Germany"])).toHaveLength(1);
    expect(extractNationalSquad(EURO_PAGE, ["France"])).toBeNull();
  });

  it("acepta títulos con link al seleccionado", () => {
    const page = "===[[Spain national football team|Spain]]===\n{{nat fs g player|name=[[Xavi]]}}";
    expect(extractNationalSquad(page, ["Spain"])).toHaveLength(1);
  });
});

const TABLE_PAGE = `
==Squad==
{| class="wikitable"
! N !! Pos. !! Nat. !! Name !! Age
|-
| 1 || GK || {{flagicon|CRC}} || [[Keylor Navas]] || 30
|-
| 4 || [[Defender (association football)|DF]] || {{flagicon|ESP}} || [[Sergio Ramos]] ([[Captain (association football)|captain]]) || 31
|-
| 20 || FW || {{flagicon|ESP}} || {{sortname|Marco|Asensio}} || 21
|}
==Transfers==
{| class="wikitable"
|-
| {{flagicon|FRA}} || [[Fichado Afuera]] || [[Lyon]]
|}
==Statistics==
{| class="wikitable"
|-
| MF || {{flagicon|ENG}} || [[Solo Estadística]] || 3
|}
`;

const STATS_PAGE = `
==Player statistics==
{| class="wikitable"
! No. !! Pos !! Nat !! Player !! Apps
|-
| || MF || {{flagicon|ENG}} || [[Ian Callaghan]] || 48
|-
|| GK
| {{flagicon|ENG}}
| [[Ray Clemence]]
| 62
|}
`;

const ES_PAGE = `
== Plantilla ==
{{Equipo inicio}}
{{Jugador de fútbol|nombre=[[Franco Armani]]|pos=POR|nac=ARG|número=1}}
{{Equipo fin}}
=== Cedidos ===
{{Jugador de fútbol|nombre=[[Prestado Dos]]|pos=DEL|nac=ARG}}
`;

const PT_TABLE = `
== Elenco ==
{| class="wikitable"
|-
| 1 || GOL || {{Bandeira|BRA}} [[Diego Alves]]
|-
| 9 || ATA || {{flagicon|BRA}} [[Gabriel Barbosa|Gabigol]]
|}
`;

describe("extractTablePlayers / extractClubSquad con tablas", () => {
  it("lee la tabla del plantel y no la de transferencias ni estadísticas", () => {
    const squad = extractClubSquad(TABLE_PAGE);
    expect(squad.from).toBe("tabla del plantel");
    expect(squad.players).toEqual([
      { name: "Keylor Navas", link: "Keylor Navas", birth: null, nat: "CRC" },
      { name: "Sergio Ramos", link: "Sergio Ramos", birth: null, nat: "ESP" },
      { name: "Marco Asensio", link: "Marco Asensio", birth: null, nat: "ESP" },
    ]);
  });

  it("si no hay plantel, usa la tabla de estadísticas", () => {
    const squad = extractClubSquad(STATS_PAGE);
    expect(squad.from).toBe("tabla de estadísticas");
    expect(squad.players.map((p) => p.name)).toEqual(["Ian Callaghan", "Ray Clemence"]);
  });

  it("entiende plantillas y secciones en español", () => {
    const squad = extractClubSquad(ES_PAGE);
    expect(squad.from).toBe("plantilla");
    expect(squad.players).toEqual([{ name: "Franco Armani", link: "Franco Armani", birth: null, nat: "ARG" }]);
  });

  it("entiende tablas en portugués", () => {
    expect(extractClubSquad(PT_TABLE).players.map((p) => [p.name, p.nat])).toEqual([
      ["Diego Alves", "BRA"],
      ["Gabigol", "BRA"],
    ]);
  });

  it("usa la columna del nombre cuando la tabla la tiene", () => {
    const page = `
==First-team squad==
{| class="wikitable"
! scope="col" | No. !! Pos. !! scope="col" | Player !! Nat. !! Signed from
|-
| 1 || GK || [[Alisson Becker|Alisson]] || {{flagicon|BRA}} || [[AS Roma|Roma]]
|-
| 4 || DF || style="text-align:left" | [[Virgil van Dijk]] || {{flagicon|NED}} || [[Southampton F.C.|Southampton]]
|-
! colspan="5" | Out on loan
|-
| 9 || FW || [[Prestado Tres]] || {{flagicon|ARG}} || Academia
|}`;
    expect(extractClubSquad(page).players).toEqual([
      { name: "Alisson", link: "Alisson Becker", birth: null, nat: "BRA" },
      { name: "Virgil van Dijk", link: "Virgil van Dijk", birth: null, nat: "NED" },
    ]);
  });

  it("devuelve vacío si no hay nada", () => {
    expect(extractClubSquad("== Historia ==\nTexto")).toEqual({ players: [], from: null });
  });
});

describe("extractClubSquad", () => {
  it("deja afuera cedidos y transferencias", () => {
    const { players: squad, from } = extractClubSquad(SEASON_PAGE);
    expect(from).toBe("plantilla");
    expect(squad.map((p) => p.name)).toEqual(["Thibaut Courtois", "Vinícius Júnior", "Juan Pérez"]);
    expect(squad[1]).toMatchObject({ nat: "BRA", link: "Vinícius Júnior" });
    expect(squad[2].link).toBeNull();
  });
});

describe("títulos de página", () => {
  it("temporadas como las escribe Wikipedia", () => {
    expect(wikipediaSeasonLabel("1955-56")).toBe("1955–56");
    expect(wikipediaSeasonLabel("1999-00")).toBe("1999–2000");
    expect(wikipediaSeasonLabel("1999-2000")).toBe("1999–2000");
    expect(wikipediaSeasonLabel("1960")).toBe("1960");
  });

  it("temporadas del club según el torneo", () => {
    expect(clubSeasonLabels("uefa-champions-league", "2023-24", true)).toEqual(["2023–24"]);
    expect(clubSeasonLabels("copa-libertadores", "2000", false)).toEqual(["2000", "1999–2000", "2000–01"]);
    expect(clubSeasonLabels("copa-mundial-de-clubes-de-la-fifa-formato-de-7-equipos", "2020", true)).toEqual(["2020–21"]);
    expect(clubSeasonLabels("copa-mundial-de-clubes-de-la-fifa-formato-de-7-equipos", "2012", false)[0]).toBe("2012");
    expect(clubSeasonLabels("copa-mundial-de-clubes-de-la-fifa-32-equipos", "2025", true)).toEqual(["2024–25"]);
  });

  it("temporadas de liga", () => {
    expect(clubSeasonLabels("laliga-esp", "1999-00", true)).toEqual(["1999–2000"]);
    expect(clubSeasonLabels("premier-league-eng", "2025-26", true)).toEqual(["2025–26"]);
    expect(clubSeasonLabels("serie-a-ita", "1898", true)).toEqual(["1897–98", "1898"]);
    expect(clubSeasonLabels("campeonato-brasileno-serie-a-bra", "2019", false)[0]).toBe("2019");
    const historicos = "primera-division-campeonatos-historicos-arg";
    expect(clubSeasonLabels(historicos, "Apertura 1998", false)).toEqual(["1998–99", "1998"]);
    expect(clubSeasonLabels(historicos, "Clausura 1999", false)).toEqual(["1998–99", "1999"]);
    expect(clubSeasonLabels(historicos, "Final 2013", false)).toEqual(["2012–13", "2013"]);
    expect(clubSeasonLabels(historicos, "Superfinal 2012-13", false)).toEqual(["2012–13"]);
    expect(clubSeasonLabels(historicos, "Metropolitano 1976", false)[0]).toBe("1976");
    expect(clubSeasonLabels(historicos, "2016-17", false)).toEqual(["2016–17"]);
    expect(clubSeasonLabels("torneo-apertura-arg", "2025", false)[0]).toBe("2025");
  });

  it("páginas de planteles de selecciones", () => {
    expect(nationalSquadPages("eurocopa", "1964")[0]).toBe("UEFA Euro 1964 squads");
    expect(nationalSquadPages("copa-america", "2016")).toEqual(["Copa América Centenario squads"]);
    expect(nationalSquadPages("copa-america", "1959 (Ecuador)")[0]).toBe("1959 South American Championship (Ecuador) squads");
    expect(nationalSquadPages("copa-mundial-de-la-fifa", "2026")).toEqual(["2026 FIFA World Cup squads"]);
  });

  it("nombre para mostrar desde el título", () => {
    expect(displayNameFromTitle("Marcelo (footballer, born 1988)")).toBe("Marcelo");
  });
});

const FINALS = `
===First leg===
{{Football box
|date=6 September 1978
|team1=[[Deportivo Cali]] {{flagicon|COL}}
|score=0–0
|team2={{flagicon|ARG}} [[Boca Juniors]]
}}
{| width=92%
|-
|{{Football kit|pattern_la=}}
|}
{| width="100%"
|valign="top" width="40%"|
{| style="font-size:90%" cellspacing="0" cellpadding="0"
|colspan="4"|
|-
!width=25| !!width=25|
|-
|GK ||'''1''' ||{{flagicon|COL}} [[Pedro Zape]]
|-
|FW ||'''9''' ||{{flagicon|ARG}} [[Alberto Benítez]]
|-
|colspan=3|'''Manager:'''
|-
|colspan=4|{{flagicon|ARG}} [[Carlos Bilardo]]
|}
|valign="top" width="50%"|
{| style="font-size:90%; margin:auto" cellspacing="0" cellpadding="0"
|colspan="4"|
|-
!width=25| !!width=25|
|-
|GK ||'''1''' ||{{flagicon|ARG}} [[Hugo Gatti]]
|-
|DF ||'''2''' ||{{flagicon|ARG}} [[Vicente Pernía]] ([[Captain (association football)|c]])
|-
|colspan=3|'''Substitutes:'''
|-
|MF ||'''14''' ||{{flagicon|ARG}} [[Ernesto Mastrángelo]] || {{suboff|70}}
|-
|colspan=3|'''Manager:'''
|-
|colspan=4|{{flagicon|ARG}} [[Juan Carlos Lorenzo]]
|}
|}
===Second leg===
{{Football box
|team1={{flagicon|ARG}} [[Boca Juniors]]
|team2=[[Deportivo Cali]] {{flagicon|COL}}
}}
{| width="100%"
|valign="top"|
{| style="font-size:90%"
|GK ||'''1''' ||{{flagicon|ARG}} [[Hugo Gatti]]
|-
|MF ||'''8''' ||{{flagicon|ARG}} [[Jorge Ribolzi]]
|}
|valign="top"|
{| style="font-size:90%"
|GK ||'''1''' ||{{flagicon|COL}} [[Pedro Zape]]
|}
|}
`;

describe("extractFinalLineups", () => {
  const isBoca = (team: string) => team.includes("Boca Juniors");

  it("junta los jugadores del campeón en todos los partidos, sin el técnico", () => {
    expect(extractFinalLineups(FINALS, isBoca)?.map((p) => p.name)).toEqual([
      "Hugo Gatti",
      "Vicente Pernía",
      "Ernesto Mastrángelo",
      "Jorge Ribolzi",
    ]);
  });

  it("null si no hay partidos o el campeón no jugó", () => {
    expect(extractFinalLineups("== Final ==\nTexto", isBoca)).toBeNull();
    expect(extractFinalLineups(FINALS, (t) => t.includes("River"))).toBeNull();
  });

  it("innerTables devuelve solo las tablas sin tablas adentro", () => {
    expect(innerTables("{|\n|a\n{|\n|b\n|}\n|}\n{|\n|c\n|}").map((t) => t.text)).toEqual(["{|\n|b\n|}", "{|\n|c\n|}"]);
  });

  it("páginas de las finales", () => {
    expect(libertadoresFinalsPages("1978")[0]).toBe("1978 Copa Libertadores finals");
  });
});

describe("planteles en otros formatos", () => {
  it("lee {{fb si player}}", () => {
    const page = `==Players==\n===Squad information===\n{{fb si header}}\n{{fb si player |p=[[Iker Casillas]] |nb=ESP |n=1 |pos=GK}}\n{{fb si player |p=[[Gabriel Heinze]] |nb=ARG |pos=DF}}`;
    const squad = extractClubSquad(page);
    expect(squad.from).toBe("plantilla");
    expect(squad.players.map((p) => [p.name, p.nat])).toEqual([
      ["Iker Casillas", "ESP"],
      ["Gabriel Heinze", "ARG"],
    ]);
  });

  it("lee listas con viñetas en subsecciones del plantel", () => {
    const page = `==Squad==\n===Goalkeepers===\n* {{flagicon|GER}} [[Oliver Kahn]]\n===Defenders===\n* {{flagicon|BRA}}{{flagicon|POR}} [[Lúcio]]\n* {{flagicon|IRN}} [[Ali Karimi (footballer, born 1978)|Ali Karimi]]\n==Competitions==\n* [[DFB-Pokal]]`;
    const squad = extractClubSquad(page);
    expect(squad.from).toBe("lista del plantel");
    expect(squad.players.map((p) => p.name)).toEqual(["Oliver Kahn", "Lúcio", "Ali Karimi"]);
    expect(squad.players[0].nat).toBe("GER");
  });

  it("lee el plantel en texto con rótulos de posición y corta en el técnico", () => {
    const page = `==Squad==\n{| class="wikitable"\n|-\n|'''Goalkeeper:''' [[Uli Stein]] (34).<br />\n'''Defenders:''' [[Ditmar Jakobs]] (33 / 4); [[Manfred Kaltz]] (32 / 9).<br />\n'''Forwards:''' [[Horst Hrubesch]] ([[Captain (association football)|captain]]; 32 / 27).\n\n'''Manager:''' [[Ernst Happel]] {{flagicon|Austria}}.\n\n'''On the roster but did not appear in a Bundesliga match:''' [[Heinz-Josef Koitka]].\n|}`;
    expect(extractClubSquad(page).players.map((p) => p.name)).toEqual([
      "Uli Stein",
      "Ditmar Jakobs",
      "Manfred Kaltz",
      "Horst Hrubesch",
      "Heinz-Josef Koitka",
    ]);
  });

  it("prefiere la lista si la tabla de diseño trae menos", () => {
    const page = `== Plantel ==\n{| class="toccolours"\n|-\n|valign="top"|\n'''Guardametas'''\n*{{bandera|ARG}} '''''[[Germán Burgos]]'''''\n*{{bandera|ARG}} [[Roberto Bonano]]\n\n'''Entrenador'''\n* {{bandera|ARG}} [[Ramón Díaz (futbolista argentino)|Ramón Díaz]]\n\n'''Delanteros'''\n*{{bandera|URU}} '''''[[Enzo Francescoli]]''''' {{cap}}\n|}`;
    expect(extractClubSquad(page).players.map((p) => p.name)).toEqual(["Germán Burgos", "Roberto Bonano", "Enzo Francescoli"]);
  });

  it("filas en una línea que empiezan con || y encabezado escrito con |", () => {
    const inline = `==Player details==\n{| class="wikitable"\n|-\n! No. !! Nat. !! Player !! Pos.\n|-\n||1||{{flagicon|NED}}||[[Kenneth Vermeer]]||GK\n|-\n||7||{{flagicon|NED}}||[[Dirk Kuyt]]||FW\n|}`;
    expect(extractClubSquad(inline).players.map((p) => p.name)).toEqual(["Kenneth Vermeer", "Dirk Kuyt"]);
    const plain = `==Squad and statistics==\n{| class="wikitable"\n|-\n| No. || Player || Nat.\n|-\n|'''1'''||[[Manuel Neuer]]||[[File:Flag of Germany.svg|20px|German]]\n|}`;
    expect(extractClubSquad(plain).players.map((p) => p.name)).toEqual(["Manuel Neuer"]);
  });

  it("no toma el cuerpo técnico de una subsección de Players", () => {
    const page = `==Players==\n===First-team squad===\n* [[Uno Jugador]]\n===Coaching staff===\n{| class="wikitable"\n! Name !! Role\n|-\n| [[Un Técnico]] || Manager\n|}`;
    expect(extractClubSquad(page).players.map((p) => p.name)).toEqual(["Uno Jugador"]);
  });

  it("si el plantel trae menos de 11 y las estadísticas más, usa las estadísticas", () => {
    const rows = Array.from({ length: 12 }, (_, i) => `|-\n| MF || [[Jugador ${i}]]`).join("\n");
    const page = `==Squad==\n{| class="wikitable"\n! Pos !! Name\n|-\n| MF || [[Solo Uno]]\n|}\n==Statistics==\n{| class="wikitable"\n! Pos !! Name\n${rows}\n|}`;
    const squad = extractClubSquad(page);
    expect(squad.from).toBe("tabla de estadísticas");
    expect(squad.players).toHaveLength(12);
  });
});

describe("temporadas de copas y supercopas", () => {
  it("copas: la temporada del título; supercopas de agosto e Intercontinental: la que arranca", () => {
    expect(clubSeasonLabels("copa-del-rey-esp", "2013-14", true)).toEqual(["2013–14"]);
    expect(clubSeasonLabels("copa-del-rey-esp", "1913 (UECF)", true)).toEqual(["1912–13", "1913"]);
    expect(clubSeasonLabels("supercopa-de-la-uefa", "2014", true)).toEqual(["2014–15", "2014"]);
    expect(clubSeasonLabels("community-shield-eng", "1999", true)[0]).toBe("1999–2000");
    expect(clubSeasonLabels("copa-intercontinental", "1998", true)[0]).toBe("1998–99");
    expect(clubSeasonLabels("copa-intercontinental", "2000", false)[0]).toBe("2000");
    expect(clubSeasonLabels("copa-de-ferias", "1955-58", true)).toEqual(["1957–58"]);
    expect(clubSeasonLabels("copa-sudamericana", "2014", false)[0]).toBe("2014");
    expect(clubSeasonLabels("copa-argentina-arg", "2011-12", false)).toEqual(["2011–12"]);
  });
});

describe("isSeasonOf / plausibleSource", () => {
  it("acepta la página de la temporada y rechaza el artículo del club", () => {
    expect(isSeasonOf("1944–45 FC Barcelona season", "1944-45")).toBe(true);
    expect(isSeasonOf("Temporada 1958-59 del FC Barcelona", "1958-59")).toBe(true);
    expect(isSeasonOf("FC Barcelona", "1944-45")).toBe(false);
    expect(isSeasonOf("2024–25 FC Barcelona season", "1944-45")).toBe(false);
  });
  it("descarta filas viejas cuya fuente es el artículo del club", () => {
    expect(plausibleSource("https://en.wikipedia.org/wiki/FC_Barcelona", "1944-45")).toBe(false);
    expect(plausibleSource("https://en.wikipedia.org/wiki/1944%E2%80%9345_FC_Barcelona_season", "1944-45")).toBe(true);
    expect(plausibleSource("https://en.wikipedia.org/wiki/Copa_Am%C3%A9rica_Centenario_squads", "2016")).toBe(true);
    expect(plausibleSource("Fjelstul World Cup Database", "1930")).toBe(true);
  });
});

describe("stripNoise", () => {
  it("saca las referencias autocerradas con / en el nombre sin comerse el resto", () => {
    const text = 'a<ref name="25/26Third"/> b {{fb si player |p=[[Joan Garcia]]}} c<ref>x</ref> d<references />';
    expect(stripNoise(text)).toBe("a b {{fb si player |p=[[Joan Garcia]]}} c d<references />");
  });
});
