#!/bin/bash
cd "$(dirname "$0")/.."
mkdir -p build/bin build/run
node - <<'N'
const fs=require("fs"),{execSync}=require("child_process");
const nin=fs.readFileSync("build/build.ninja","utf8");
const obj="Main/CMakeFiles/usc-game.dir/src/Gauge.cpp.obj";
const at=nin.indexOf("build "+obj),blk=nin.slice(at,at+6000);
const v=k=>(new RegExp("^  "+k+" = (.*)$","m").exec(blk)||[,""])[1].replace(/\$:/g,":");
const li=nin.indexOf("CXX_EXECUTABLE_LINKER__usc-game"),lb=nin.slice(li,li+20000);
const libs=(/^  LINK_LIBRARIES = (.*)$/m.exec(lb))[1].replace(/\$:/g,":");
const objs=[...new Set(nin.match(/Main\/CMakeFiles\/usc-game\.dir\/[^\s:]*\.obj/g))].filter(o=>!/[Mm]ain\.cpp\.obj$/.test(o));
fs.writeFileSync("build/test.sh",`cd "$(dirname "$0")"\ng++ -mconsole ${v("DEFINES").replace(/\\\\"/g,'\\"')} ${v("INCLUDES")} ${v("FLAGS")} -c ../tests/gauge.cpp -o gauge.obj && g++ -mconsole gauge.obj ${objs.join(" ")} ${libs} -o bin/gauge-test.exe\n`);
N
MSYSTEM=UCRT64 tools/msys64/usr/bin/bash.exe -l "$PWD/build/test.sh" 2>&1 | tail -30
bash deps.sh build/bin/gauge-test.exe build/run > /dev/null; cp build/bin/gauge-test.exe build/run/ && build/run/gauge-test.exe; echo "código $?"
