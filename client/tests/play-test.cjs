// Compila build/play/usc-game-test.exe: o mesmo jogo, mas o autoplay grava o score e falha notas à escolha.
// VF_NEARS / VF_LATE / VF_MISS = quantas notas saem NEAR, CRITICAL sem S e ERROR. O código do jogo não muda.
require("fs").mkdirSync(require("path").join(__dirname,"../build/play"),{recursive:true});
const fs = require("fs"), src = "source/Main/src/";
const nin = fs.readFileSync("build/build.ninja", "utf8");
const patch = (f, pairs) => { let s = fs.readFileSync(src + f, "utf8").replace(/\r\n/g, "\n");
  for (const [a, b] of pairs) { if (s.split(a).length !== 2) throw Error(`${f}: ${s.split(a).length - 1} x ${a}`); s = s.replace(a, () => b); }
  fs.writeFileSync(`build/play/${f}`, s); };
patch("Scoring.cpp", [["\t\t\t\t\tm_TickHit(tick, buttonCode, 0);\n\t\t\t\t\tprocessed = true;", `					static int n = 0; n++;
					auto env = [](const char* k) { const char* v = getenv(k); return v ? atoi(v) : 0; };
					int nears = env("VF_NEARS"), late = env("VF_LATE"), miss = env("VF_MISS");
					if (n > 5 && n <= 5 + miss) m_TickMiss(tick, buttonCode, 0);
					else if (n > 40 && n <= 40 + nears) m_TickHit(tick, buttonCode, 60);
					else m_TickHit(tick, buttonCode, n > 80 && n <= 80 + late ? 30 : 0);
					processed = true;`]]);
patch("ScoreScreen.cpp", [["if (!m_autoplay && !m_autoButtons && game->GetChartIndex()", "if (game->GetChartIndex()"]]);
patch("Game.cpp", [["\t\tm_track->hitEffectAutoplay |= m_scoring.autoplayInfo.IsAutoplayButtons();", "\t\tm_scoring.autoplayInfo.autoplay = true;\n\t\tm_track->hitEffectAutoplay |= true;"], ["		if (m_scoring.autoplayInfo.IsAutoplayButtons()) return false;\n		if (m_isPracticeSetup)", "		if (m_isPracticeSetup)"]]);
const v = (blk, k) => (new RegExp("^  " + k + " = (.*)$", "m").exec(blk) || [, ""])[1].replace(/\$:/g, ":");
const lines = ["Scoring", "ScoreScreen", "Game"].map((f) => { const at = nin.indexOf(`build Main/CMakeFiles/usc-game.dir/src/${f}.cpp.obj`), b = nin.slice(at, at + 6000);
  return `g++ ${v(b, "DEFINES").replace(/\\\\"/g, '\\"')} ${v(b, "INCLUDES")} -I../${src} ${v(b, "FLAGS").replace(/-MD|-MT \S+|-MF \S+/g, "")} -c play/${f}.cpp -o play/${f}.obj &`; });
const li = nin.indexOf("CXX_EXECUTABLE_LINKER__usc-game"), lb = nin.slice(li, li + 20000), libs = v(lb, "LINK_LIBRARIES");
const objs = [...new Set(nin.match(/Main\/CMakeFiles\/usc-game\.dir\/[^\s:]*\.(obj|res)/g))].filter((o) => !/\/(Scoring|ScoreScreen|Game)\.cpp\.obj$/.test(o));
fs.writeFileSync("build/play.sh", `cd "$(dirname "$0")"\n${lines.join("\n")}\nwait\ng++ -mwindows play/*.obj ${objs.join(" ")} ${libs} -o play/usc-game-test.exe\n`);
