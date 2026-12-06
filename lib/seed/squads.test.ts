import { describe, expect, it } from "vitest";
import {
  clubSeasonLabels,
  displayNameFromTitle,
  extractClubSquad,
  extractNationalSquad,
  findTemplates,
  nationalSquadPages,
  parseBirthDate,
  parseNameField,
  sections,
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
