#!/bin/bash
# Põe o jogo compilado, e as DLL de que precisa, na pasta game
cd "$(dirname "$0")"; cp source/bin/usc-game.exe game/usc-game.exe && bash deps.sh source/bin/usc-game.exe game
