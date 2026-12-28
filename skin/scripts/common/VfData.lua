-- Numbers sent by the VF Companion program (http://localhost:5174), when it is open:
-- VF6 and VF7 of the player, exact chart levels and the suggested goals.
-- The last answer is kept in JSON/vf.txt, so the results screen can read it too.
--
-- Line 1: VF4 <version> <vf6> <vf7> <lowest vf6 in the top 50> <lowest vf7 in the top 50>
-- Others: <hash> <level> <vf6> <vf7> <place in the vf6 top 50> <place in the vf7 top 50> <radar> [<score> <clear> <gain> <difficulty> <chance>]
-- Radar: notes,peak,tsumami,tricky,handtrip,onehand from 0 to 200, sometimes more, or "-" without one.
-- Every VF is in thousandths. A chart outside the top 50 has 0.

local URL = "http://localhost:5174/usc/skin"
local INTERVAL = 5
-- The chart chosen in the app ("Go to the chart in USC"): the answer is its hash, only once
local PICK_URL = "http://localhost:5174/usc/pick"
local PICK_INTERVAL = 1

local floor = math.floor
local max = math.max
local min = math.min

local GRADES = {
	{ 9900000, 105 }, { 9800000, 102 }, { 9700000, 100 }, { 9500000, 97 }, { 9300000, 94 },
	{ 9000000, 91 }, { 8700000, 88 }, { 8000000, 85 }, { 7000000, 82 }, { 0, 80 },
}

local LAMPS = {
	[6] = { [1] = 50, [2] = 100, [3] = 102, [3.5] = 102, [4] = 105, [5] = 110 },
	[7] = { [1] = 50, [2] = 100, [3] = 102, [3.5] = 104, [4] = 106, [5] = 110 },
}

---@class VfData
local VfData = { charts = {}, loaded = false, pickTimer = 0, picking = false, timer = INTERVAL, version = "", waiting = false }

---@return string
local function getFilePath()
	return path.Absolute(("skins/%s/JSON/vf.txt"):format(game.GetSkin()))
end

-- The skin draws from 0 to 1. More than that would leave the jacket.
---@param text string
---@return RadarData|nil
local function parseRadar(text)
	local values = {}

	for value in text:gmatch("%d+") do
		values[#values + 1] = min(tonumber(value) / 200, 1)
	end

	if #values == 6 then
		return {
			notes = values[1],
			peak = values[2],
			tsumami = values[3],
			tricky = values[4],
			handTrip = values[5],
			oneHand = values[6],
		}
	end
end

---@param text string|nil
---@return boolean
function VfData:parse(text)
	local version, vf6, vf7, min6, min7 =
		(text or ""):match("^VF4 (%S+) (%d+) (%d+) (%d+) (%d+)")

	if not version then
		return false
	end

	local charts = {}

	for hash, level, v6, v7, rank6, rank7, radar, rest in
		text:gmatch("\n(%x+) ([%d%.]+) (%d+) (%d+) (%d+) (%d+) (%S+)([^\n]*)")
	 do
		local chart = {
			level = tonumber(level),
			[6] = tonumber(v6),
			[7] = tonumber(v7),
			radar = parseRadar(radar),
			rank = { [6] = tonumber(rank6), [7] = tonumber(rank7) },
		}
		local score, clear, gain, difficulty, chance =
			rest:match("^ (%d+) (%S+) (%d+) ([%d%.]+) (%d+)")

		if score then
			chart.goal = {
				chance = tonumber(chance),
				clear = clear,
				difficulty = tonumber(difficulty),
				gain = tonumber(gain),
				score = tonumber(score),
			}
		end

		charts[hash] = chart
	end

	self.charts = charts
	self.loaded = true
	self.version = version
	self.total = { [6] = tonumber(vf6), [7] = tonumber(vf7) }
	self.lowest = { [6] = tonumber(min6), [7] = tonumber(min7) }

	return true
end

---@return boolean
local function isEnabled()
	return getSetting("useCompanion", true)
end

function VfData:load()
	if not isEnabled() then
		return self
	end

	local file = io.open(getFilePath(), "r")

	if file then
		self:parse(file:read("*all"))
		file:close()
	end

	return self
end

-- Asks for news every few seconds, without stopping the game. Nothing happens if the program is closed.
---@param dt deltaTime
function VfData:update(dt)
	if not isEnabled() then
		return
	end

	self.timer = self.timer + dt

	if self.waiting or (self.timer < INTERVAL) then
		return
	end

	self.waiting = true
	self.timer = 0

	Http.GetAsync(URL .. "?since=" .. self.version, {}, function(response)
		self.waiting = false

		if (response.status == 200) and self:parse(response.text) then
			local file = io.open(getFilePath(), "w")

			if file then
				file:write(response.text)
				file:close()
			end
		end
	end)
end

-- Only the USC from this mod knows songwheel.pick. The original one ignores it.
---@param dt deltaTime
function VfData:updatePick(dt)
	if not isEnabled() then
		return
	end

	self.pickTimer = self.pickTimer + dt

	if self.picking or (self.pickTimer < PICK_INTERVAL) then
		return
	end

	self.picking = true
	self.pickTimer = 0

	Http.GetAsync(PICK_URL, {}, function(response)
		self.picking = false

		if (response.status == 200) and response.text:match("^%x+$") then
			songwheel.pick = response.text
		end
	end)
end

---@param hash string|nil
---@return table|nil
function VfData:get(hash)
	return hash and self.charts[hash:lower()]
end

-- Radar of an official chart. The skin's own list stops in 2023.
---@param hash string|nil
---@return RadarData|nil
function VfData:getRadar(hash)
	local chart = self:get(hash)

	return chart and chart.radar
end

-- Formula that decides the total and the top 50: VF6, unless the player only wants VF7.
-- Without the program there is only the skin's own VF6.
---@return 6|7
function VfData:getMain()
	return (self.loaded and (getSetting("volforceDisplay", "BOTH") == "VF 7")) and 7 or 6
end

---@return boolean
function VfData:showsBoth()
	return self.loaded and (getSetting("volforceDisplay", "BOTH") == "BOTH")
end

-- Level with its decimal ("19.1") for official charts. Below 17 the arcade has none.
-- The original USC does not send the hash to every screen, and it is empty after leaving a song: there, the last chart selected is used.
---@param level integer
---@param hash string|nil
---@return string
function VfData:formatLevel(level, hash)
	local known = hash and (hash ~= "")
	local chart = self:get(known and hash or getSetting("_diffKey", ""))

	if chart and (level >= 17) and (floor(chart.level) == level) then
		return ("%.1f"):format(chart.level)
	end

	return ("%02d"):format(level)
end

-- VF of one result, in thousandths. The order matters: it rounds like Tachi does.
---@param formula 6|7
---@param level number
---@param score integer
---@param badge number
---@return integer
function VfData:calculate(formula, level, score, badge)
	local lamp = LAMPS[formula][badge]
	local grade = 80

	if not lamp then
		return 0
	end

	for _, row in ipairs(GRADES) do
		if score >= row[1] then
			grade = row[2]
			break
		end
	end

	if formula == 6 then
		level = floor(level)
	end

	return floor((level * 2 * (score / 10000000) * grade * lamp) / 1000)
end

-- How much a result added to the total, together with the best score and clear from before.
---@param formula 6|7
---@param data result
---@return integer|nil
function VfData:getGain(formula, data)
	local chart = self:get(data.chartHash) or self:get(getSetting("_diffKey", ""))

	if not chart then
		return
	end

	local score = data.score
	local badge = data.badgeEx or data.badge

	if badge < 1 then
		return 0
	end

	for _, old in ipairs(data.highScores or {}) do
		score = max(score, old.score or 0)
		badge = max(badge, old.badgeEx or old.badge or 0)
	end

	local before = (chart[formula] > 0) and chart[formula] or self.lowest[formula]

	return max(0, self:calculate(formula, chart.level, score, badge) - before)
end

return VfData
