---@diagnostic disable

--#region Require

local Clears = require("common/constants/Clears")
local DifficultyNames = require("common/constants/DifficultyNames")
local Grades = require("common/constants/Grades")
local VfData = require("common/VfData")
local isOfficialChart = require("common/helpers/isOfficialChart")

--#endregion

local floor = math.floor

---@param diff Difficulty
---@return number
local function calculateVolforce(diff)
	local chart = VfData:get(diff.hash)

	if chart and diff.scores[1] then
		return VfData:calculate(VfData:getMain(), chart.level, diff.scores[1].score, diff.topBadgeEx or diff.topBadge)
	end

	-- The program knows which charts are official: the others give no VF
	if VfData.loaded then
		return 0
	end

	if (#diff.scores < 1) or (not isOfficialChart(diff.jacketPath)) then
		return 0
	end

	local level = diff.level
	local score = diff.scores[1].score

	if not (level and score) then
		return 0
	end

	local clearRate = Clears:get(diff.topBadgeEx or diff.topBadge, true)
	local gradeRate = Grades:get(score, true)

	return floor(level * (score / 10000000) * clearRate * gradeRate * 2 * 10)
end

---@return Difficulty[]
local function getDiffsWithVolforce()
	local diffs = {}

	for i, song in ipairs(songwheel.allSongs) do
		for _, diff in ipairs(song.difficulties) do
			diff.score = (diff.scores[1] and diff.scores[1].score) or 0
			diff.songIndex = i
			diff.title = song.title
			diff.volforce = calculateVolforce(diff)

			diffs[#diffs + 1] = diff
		end
	end

	table.sort(diffs, function(l, r)
		if l.volforce == r.volforce then
			return l.score > r.score
		end

		return l.volforce > r.volforce
	end)

	return diffs
end

---@param diffs Difficulty[]
---@return number, TopPlays
local function getTotalVolforce(diffs)
	local lastIndex = math.min(#diffs, 50)
	local total = 0
	local topPlays = {}
	local main = VfData:getMain()

	for i, diff in ipairs(diffs) do
		local chart = VfData:get(diff.hash)

		-- The program also counts charts that are not installed, so it decides what is in the top 50
		if (diff.volforce > 0) and ((not chart) or (chart.rank[main] > 0)) then
			topPlays[diff.id] = {
				clear = Clears:get(diff.topBadgeEx or diff.topBadge),
				hash = diff.hash,
				diffName = DifficultyNames:get(diff.jacketPath, diff.difficulty, true),
				jacketPath = diff.jacketPath,
				level = diff.level,
				rank = (chart and chart.rank[main]) or i,
				score = diff.score,
				title = diff.title,
				volforce = diff.volforce,
				volforce7 = chart and VfData:showsBoth() and VfData:calculate(7, chart.level, diff.score, diff.topBadgeEx or diff.topBadge),
			}

			total = total + diff.volforce
		end

		if i == lastIndex then
			game.SetSkinSetting("_minimumVolforce", diff.volforce)

			break
		end
	end

	-- The program also knows the scores of charts that are not installed
	if VfData.loaded then
		total = VfData.total[main]
		game.SetSkinSetting("_minimumVolforce", VfData.lowest[main])
	end

	game.SetSkinSetting("_volforce7", (VfData:showsBoth() and VfData.total[7]) or 0)
	game.SetSkinSetting("_volforceName", (VfData.loaded and ("VF%d"):format(main)) or "VF")

	game.SetSkinSetting("_volforce", total)

	return total, topPlays
end

---@param topPlays? TopPlays
---@param singleDiff? Difficulty
---@return number, TopPlays
local function getVolforce(topPlays, singleDiff)
	if singleDiff then
		return calculateVolforce(singleDiff)
	end

	local diffs = getDiffsWithVolforce()

	return getTotalVolforce(diffs)
end

return getVolforce

---@alias TopPlays table<integer, TopPlay>

---@class TopPlay
---@field clear integer
---@field diffName string
---@field jacket any
---@field jacketPath string
---@field level integer
---@field rank integer
---@field score integer
---@field title string
---@field volforce number
---@field volforce7? number
