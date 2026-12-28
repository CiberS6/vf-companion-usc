#!/bin/bash
# Copia para uma pasta as DLL do compilador de que um .exe precisa. Uso: deps.sh <exe> <pasta>
cd "$(dirname "$0")"; B=tools/msys64/ucrt64/bin; declare -A seen; queue=("$1")
while [ ${#queue[@]} -gt 0 ]; do
  f="${queue[0]}"; queue=("${queue[@]:1}")
  for d in $($B/objdump.exe -p "$f" | awk '/DLL Name/ {print $3}' | tr -d '\r') $([[ "$f" == *SDL2.dll ]] && echo SDL3.dll); do
    if [ -f "$B/$d" ] && [ -z "${seen[$d]}" ]; then seen[$d]=1; cp "$B/$d" "$2/"; queue+=("$B/$d"); fi
  done
done
echo "${#seen[@]} DLL"
