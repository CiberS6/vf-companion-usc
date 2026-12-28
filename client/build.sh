#!/bin/bash
# Compila o USC com o MSYS2 desta pasta. Uso: build.sh [alvo]
cd "$(dirname "$0")/source"
export MSYSTEM=UCRT64 CHERE_INVOKING=1
[ -f ../build/build.ninja ] && [ ../build/build.ninja -nt ../build.sh ] || ../tools/msys64/usr/bin/bash.exe -lc "cd '$PWD'"' && cmake -G Ninja -S . -B ../build -DCMAKE_BUILD_TYPE=Release -DCRASHDUMP=OFF -DCMAKE_CXX_STANDARD_LIBRARIES="-lopengl32 -lws2_32 -lshlwapi -ldbghelp -lgdi32 -luser32 -lkernel32 -lshell32 -lole32 -loleaut32 -luuid -lcomdlg32 -ladvapi32 -lwinmm" -DCPR_FORCE_USE_SYSTEM_CURL=ON -DCMAKE_POLICY_VERSION_MINIMUM=3.5 -DCMAKE_CXX_FLAGS="-w -fpermissive" -DCMAKE_C_FLAGS="-w -Wno-implicit-function-declaration -Wno-incompatible-pointer-types -Wno-int-conversion"' > ../cmake.log 2>&1 || { tail -25 ../cmake.log; exit 1; }
../tools/msys64/usr/bin/bash.exe -lc "cd '$PWD' && ninja -C ../build -j 14 -k 0 ${1:-usc-game}" > ../ninja.log 2>&1
code=$?; grep -E "error|undefined reference|FAILED:" ../ninja.log | sed "s#.*/##" | cut -c1-160 | sort | uniq -c | sort -rn | head -${2:-15}; tail -1 ../ninja.log | cut -c1-200; exit $code
