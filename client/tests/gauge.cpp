// Testes da barra MAXXIVE, sem abrir o jogo
#include "stdafx.h"
#include "Gauge.hpp"
#include "Scoring.hpp"
#include <cstdio>
#include <cmath>
static int bad = 0;
static void near_(const char* what, float got, float want) {
	bool ok = std::fabs(got - want) < 0.0005f; if (!ok) bad++;
	printf("%s %s: %.4f (esperado %.4f)\n", ok ? "ok  " : "ERRO", what, got, want);
}
static ScoreIndex play(GaugeType t, float g, int miss, int score) { ScoreIndex s; s.gaugeType = t; s.gauge = g; s.miss = miss; s.score = score; s.gaugeOption = 0; return s; }
#undef main
int main() {
	MapTotals t = {}; t.numSingles = 800; t.numTicks = 1200; t.numSlams = 100; // unidades: 1200+3200+300 = 4700
	GaugeMaxxive g; g.Init(t, 0, 120000);
	near_("comeca cheia", g.GetValue(), 1.f);
	g.NearHit(); near_("NEAR -4%", g.GetValue(), .96f);
	g.CritHit(); near_("CRITICAL normal nao mexe", g.GetValue(), .96f);
	g.SCritHit(); near_("S-CRITICAL sobe", g.GetValue(), .96f + 4 * 2.2f / 4700);
	g.SetValue(.5f); g.LongHit(); near_("hold/laser sobe 1/4", g.GetValue(), .5f + 2.2f / 4700);
	g.SetValue(1.f); g.ShortMiss(); near_("ERROR em nota -20%", g.GetValue(), .8f);
	g.LongMiss(); near_("ERROR em laser -5%", g.GetValue(), .75f);
	g.SetValue(.25f); g.ShortMiss(); near_("sem protecao abaixo de 30%", g.GetValue(), .05f);
	g.NearHit(); g.NearHit(); near_("NEAR nunca esvazia", g.GetValue(), .0001f);
	if (g.FailOut()) { bad++; puts("ERRO caiu com NEAR"); }
	g.LongMiss(); if (!g.FailOut()) { bad++; puts("ERRO devia ter caido"); } else puts("ok   cai com ERROR");
	g.SetValue(0.0001f); for (int i = 0; i < 700; i++) g.SCritHit(); for (int i = 0; i < 100; i++) g.SCritHit(); for (int i = 0; i < 100; i++) g.SCritHit(); 
	near_("soma dos ganhos", g.GetValue(), std::min(1.f, .0001f + 900 * 4 * 2.2f / 4700));
	near_("play MAXXIVE", Scoring::CalculateBadgeEx(play(GaugeType::Maxxive, .3f, 3, 9800000)), 3.5f);
	near_("play MAXXIVE, numero antigo", (float)Scoring::CalculateBadge(play(GaugeType::Maxxive, .3f, 3, 9800000)), 3.f);
	near_("MAXXIVE falhado", Scoring::CalculateBadgeEx(play(GaugeType::Maxxive, 0.f, 3, 9800000)), 1.f);
	near_("UC com MAXXIVE", Scoring::CalculateBadgeEx(play(GaugeType::Maxxive, .3f, 0, 9800000)), 4.f);
	near_("EXCESSIVE", Scoring::CalculateBadgeEx(play(GaugeType::Hard, .3f, 3, 9800000)), 3.f);
	ScoreIndex a = play(GaugeType::Hard, .3f, 3, 9900000), b = play(GaugeType::Maxxive, .3f, 3, 9800000);
	near_("melhor dos dois", Scoring::CalculateBestBadgeEx({&a, &b}), 3.5f);
	near_("sem plays", Scoring::CalculateBestBadgeEx({}), 0.f);
	printf(bad ? "%d ERROS\n" : "tudo certo\n", bad); return bad;
}
