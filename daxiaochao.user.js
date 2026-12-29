// ==UserScript==
// @name         三国杀小抄 Lite
// @namespace    https://greasyfork.org/scripts/448004
// @version      0.22.0
// @author       三国杀小抄
// @description  三国杀记牌器
// @license      GPL-3.0-or-later
// @icon         https://i0.hdslb.com/bfs/new_dyn/4b250e9d66e92f864cb86ec26afe1bd93432718.png@128w.avif
// @homepage     https://github.com/llsccm/tracker#readme
// @homepageURL  https://github.com/llsccm/tracker#readme
// @source       https://github.com/llsccm/tracker.git
// @supportURL   https://github.com/llsccm/tracker/issues
// @downloadURL  https://cdn.jsdelivr.net/gh/llsccm/tracker@releases/daxiaochao.user.js
// @updateURL    https://cdn.jsdelivr.net/gh/llsccm/tracker@releases/daxiaochao.meta.js
// @match        *://game.4399iw2.com/yxsgs/*
// @match        *://my.4399.com/yxsgs/*
// @match        *://*.sanguosha.com/*
// @match        *://web.kuaiwan.com/kwsgsn/*
// @match        *://wan.baidu.com/microend?gameId=19793595/*
// @match        *://www.7k7k.com/special/sgs/?*
// @match        *://playgame.iqiyi.com/login/iframe_page_web/top?game_id=146
// @exclude      https://game.4399iw2.com/yxxsgs/*
// @exclude      *://*.sanguosha.com/10/*
// @exclude      *://*.sanguosha.com/10th/*
// @exclude      https://wan.baidu.com/*gameId=19793616*
// @exclude      *://h5.7k7k.com/web/H5GAMES.html?gid=960982bec2f555de44ea43ca8a7ef418/*
// @exclude      *://qqgame.qq.com/webappframe/?appid=10951
// @exclude      *://s118.app1107877410.qqopenapp.com/pc/qqLobby_index.php*
// @grant        none
// @run-at       document-start
// ==/UserScript==

(function() {
	"use strict";
	function sleep(time, value) {
		return new Promise((resolve) => setTimeout(() => resolve(value), time));
	}
	async function wait(callback, times = 10, interval = 500, { immediate = false } = {}) {
		const total = Math.max(0, Math.floor(Number(times) || 0));
		let result;
		for (let i = 0; i < total; i++) {
			if (!immediate || i > 0) await sleep(interval);
			result = await Promise.resolve(callback());
			if (result) return result;
		}
		return result;
	}
	function n2N(n, A = true) {
		return [
			"",
			A ? "A" : 1,
			2,
			3,
			4,
			5,
			6,
			7,
			8,
			9,
			10,
			"J",
			"Q",
			"K"
		][n] ?? "";
	}
	function n2C(n) {
		return [
			"",
			"♥",
			"♦",
			"♠",
			"♣"
		][n] ?? "";
	}
	function getCardCnHtml(color, number) {
		const suit = n2C(color);
		const rank = n2N(number);
		const cnClass = (suit + rank).length >= 3 ? "card-cn card-cn-long" : "card-cn";
		const suitClass = getSuitClass(color);
		return `<span class="${suitClass ? `${cnClass} ${suitClass}` : cnClass}">${getSuitGlyphHtml(suit)}<span class="rank-glyph">${rank}</span></span>`;
	}
	function getCardFaceHtml(card = {}) {
		return `${card.number ? getCardCnHtml(card.color, card.number) : ""}<span class="card-name">${String(card.name || "").substring(0, 2)}</span>`;
	}
	function getSuitClass(color) {
		return SUIT_CLASS[color] || "";
	}
	function getSuitGlyphHtml(suit, suitClass = "") {
		if (!suit) return "";
		return `<span class="${suitClass ? `suit-glyph ${suitClass}` : "suit-glyph"}">${suit}</span>`;
	}
	function toSuitGlyphHtml(text = "") {
		return String(text || "").replace(/[♥♦♠♣]/g, (suit) => getSuitGlyphHtml(suit, SUIT_CLASS_BY_TEXT[suit] || ""));
	}
	var SUIT_CLASS = [
		"",
		"suit-heart",
		"suit-diamond",
		"suit-spade",
		"suit-club"
	];
	var SUIT_CLASS_BY_TEXT = {
		"♥": "suit-heart",
		"♦": "suit-diamond",
		"♠": "suit-spade",
		"♣": "suit-club"
	};
	function setSuitRecord(text = "", prefix = "") {
		if (typeof document === "undefined") return;
		const target = document.getElementById("suit");
		if (!target) return;
		target.innerHTML = prefix + toSuitGlyphHtml(text);
	}
	var ConfigBase = class {
		configName = "";
		FileName = "";
		constructor(configName) {
			this.configName = configName;
			this.longToShortObj = {};
			this.shortToLongObj = {};
		}
		parse(data) {
			if (!data) console.error("配置解析出错：" + this.configName);
			return data;
		}
		initAbbreviation(data) {
			this.abbreviationField = data;
			if (this.abbreviationField) for (let i = 0; i < this.abbreviationField.length; i++) {
				const obj = this.abbreviationField[i];
				this.longToShortObj[obj.Long] = obj.Short;
				this.shortToLongObj[obj.Short] = obj.Long;
			}
		}
		ClearData() {}
	};
	var shortName = {
		乐不思蜀: "乐",
		兵粮寸断: "兵",
		八卦阵: "八卦",
		爪黄飞电: "爪黄+1",
		的卢: "的卢+1",
		绝影: "绝影+1",
		骅骝: "骅骝+1",
		赤兔: "赤兔-1",
		大宛: "大宛-1",
		紫骍: "紫骍-1",
		紫騂: "紫骍-1",
		诸葛连弩: "连弩",
		木牛流马: "木马",
		顺手牵羊: "顺手",
		万箭齐发: "万箭",
		五谷丰登: "五谷",
		无中生有: "无中",
		过河拆桥: "过拆",
		桃园结义: "桃园",
		无懈可击: "无懈",
		南蛮入侵: "南蛮",
		借刀杀人: "借刀",
		铁索连环: "铁索",
		随机应变: "随机",
		远交近攻: "远交",
		以逸待劳: "逸劳",
		知己知彼: "知己",
		逐近弃远: "逐近",
		洞烛先机: "洞烛",
		出其不意: "出其",
		水淹七军: "水淹",
		"无懈可击·国": "国无",
		挟天子以令诸侯: "挟令",
		方天画戟: "方天戟",
		雌雄双股剑: "雌雄剑",
		青龙偃月刀: "青龙刀",
		丈八蛇矛: "丈八矛",
		朱雀羽扇: "朱雀扇",
		白银狮子: "白银",
		三尖两刃刀: "三尖刀",
		乌铁锁链: "乌铁链",
		五行鹤翎扇: "五行扇",
		太公阴符: "太公符",
		无双方天戟: "无双戟",
		束发紫金冠: "紫金冠",
		玲珑狮蛮带: "玲珑带",
		红棉百花袍: "百花袍",
		红锦百花袍: "百花袍",
		四乘粮舆: "四乘舆",
		铁蒺玄舆: "铁蒺舆",
		飞轮战舆: "飞轮舆",
		鬼龙斩月刀: "鬼龙刀",
		国风玉袍: "国风袍",
		赤炎镇魂琴: "赤炎琴",
		奇门八阵: "奇门阵",
		绝尘金戈: "绝尘+1",
		修罗炼狱戟: "修罗戟",
		虚妄之冕: "虚妄冕",
		赤血青峰: "赤青锋",
		赤血青锋: "赤青锋",
		鸾凤和鸣剑: "鸾凤剑",
		七彩神鹿: "神鹿-1",
		金乌落日弓: "金乌弓",
		刑天破军斧: "刑天斧",
		长安大舰: "长安-2",
		禅让诏书: "诏书",
		镔铁双戟: "镔铁戟",
		继往开来: "继往",
		攻守兼备: "攻守",
		进退自如: "进退",
		洪荒之力: "洪荒",
		同舟共济: "同舟",
		力争上游: "力争",
		逆水行舟: "逆水",
		撒豆成兵: "撒豆",
		移花接木: "移花",
		联军盛宴: "联军",
		调虎离山: "调虎",
		火烧连营: "火烧",
		勠力同心: "勠力",
		调剂盐梅: "调剂",
		声东击西: "声东",
		增兵减灶: "增兵",
		草木皆兵: "草木",
		唯我独尊: "独尊",
		弃甲曳兵: "弃甲",
		金蝉脱壳: "金蝉",
		故步自封: "自封",
		金鼓笙旗: "金鼓",
		党同伐异: "伐异",
		燎原之火: "燎原",
		"八卦阵(复制)": "八卦",
		"仁王盾(复制)": "仁王盾",
		"藤甲(复制)": "藤甲",
		"白银狮子(复制)": "白银狮",
		商鞅变法: "变法",
		真龙长剑: "真龙剑",
		传国玉玺: "玉玺",
		厚积形: "厚积",
		桎梏形: "桎梏",
		盈冲形: "盈冲",
		背水形: "背水",
		整肃形: "整肃",
		寸兵形: "寸兵",
		雄黄酒: "酒",
		生死与共: "生死",
		红运当头: "红运",
		有难同当: "同当",
		落井下石: "落井",
		雷公助我: "雷公",
		两肋插刀: "两肋",
		兄弟齐心: "齐心",
		无天无界: "无界",
		你死我活: "死活",
		浑天仪: "浑天仪"
	};
	var SUB_TYPE_NAMES = {
		6: "火杀",
		7: "雷杀",
		11: "冰杀",
		12: "闪闪"
	};
	var CardConfig = class CardConfig extends ConfigBase {
		cards = new Map();
		cardsByClassName = new Map();
		cardIDsOrder = [];
		constructor() {
			super("Cards_json");
			this.FileName = "sys_playcard";
		}
		static GetInstance() {
			if (this.instance == null) this.instance = new CardConfig();
			return this.instance;
		}
		parse(data) {
			if (!data) return;
			this.initAbbreviation(data.abbreviation?.field || data.abbreviation);
			this.gamePlayCards = data.GamePlayCards;
			this.initCardsByClassName();
			this.cardIDsOrder = data.GamePlayCards.card.sort((a, b) => a.c - b.c || a.d - b.d || a.h - b.h || a.m - b.m || a.g - b.g || a.f - b.f || a.a - b.a).map(({ a }) => a);
		}
		initCardsByClassName() {
			if (!this.gamePlayCards) return;
			this.addCards(this.gamePlayCards.card, true);
			this.addCards(this.gamePlayCards.card_H5);
		}
		addCards(cards, needDecode = false) {
			if (!cards || !cards.length) return;
			for (const cardData of cards) {
				if (!cardData) continue;
				const cardInfo = needDecode ? {} : cardData;
				if (needDecode) for (const [shortKey, value] of Object.entries(cardData)) {
					const longKey = this.shortToLongObj[shortKey] || shortKey;
					cardInfo[longKey] = value;
				}
				const { name, color, number, subType } = cardInfo;
				const suit = n2C(color);
				const num = n2N(number);
				cardInfo.name = SUB_TYPE_NAMES[subType] || shortName[name] || name;
				cardInfo.ncn = name + suit + num;
				cardInfo.cn = suit + num;
				cardInfo.c = suit;
				cardInfo.n = num;
				this.cards.set(cardInfo.id, cardInfo);
				if (cardInfo.res && !this.cardsByClassName.has(cardInfo.res)) this.cardsByClassName.set(cardInfo.res, cardInfo);
			}
			this.cards.set(0, {
				id: 0,
				name: "",
				color: 0,
				number: 0,
				ncn: "?",
				cn: "0",
				c: "",
				n: 0
			});
		}
		getCard(id) {
			return this.cards.get(id);
		}
		getCardName(id) {
			return this.getCard(id)?.name || "";
		}
		getCardNumber(id) {
			return this.getCard(id)?.number || 0;
		}
		getCardColor(id) {
			return this.getCard(id)?.color || 0;
		}
		getCardncn(id) {
			return this.getCard(id)?.ncn || "?";
		}
	};
	var SkillsConfig = class SkillsConfig extends ConfigBase {
		spellDict = new Map();
		markSpell = {};
		constructor() {
			super("ChaSpell_json");
			this.FileName = "cha_spell";
		}
		static GetInstance() {
			if (this.instance == null) this.instance = new SkillsConfig();
			return this.instance;
		}
		parse(data) {
			if (!data) return;
			this.initAbbreviation(data.abbreviation?.field || data.abbreviation);
			this.initSpellDict(data.GameSpells?.spell);
		}
		initSpellDict(spells) {
			if (!spells?.length) return;
			for (const spell of spells) {
				const spellInfo = {};
				for (const [shortKey, value] of Object.entries(spell)) {
					const longKey = this.shortToLongObj[shortKey] || shortKey;
					spellInfo[longKey] = value;
				}
				const id = Number(spellInfo.id);
				this.spellDict.set(id, spellInfo);
				this.markSpell[id] = shortName[spellInfo.name] || spellInfo.name;
			}
		}
		getSpell(id) {
			return this.spellDict.get(Number(id));
		}
		getSpellName(id) {
			return this.getSpell(id)?.name || "无收录技能";
		}
	};
	var CharacterConfig = class CharacterConfig extends ConfigBase {
		generalDict = {};
		constructor() {
			super("Character_json");
			this.FileName = "character";
		}
		static GetInstance() {
			if (this.instance == null) this.instance = new CharacterConfig();
			return this.instance;
		}
		parse(data) {
			if (!data) return;
			this.initGeneralDict(data.GameCharacters?.character);
		}
		initGeneralDict(characters) {
			if (!characters?.length) return;
			for (const { a, ai, b } of characters) this.generalDict[a] = (ai || "") + b?.replaceAll("&", "");
		}
		getGeneral(id) {
			return this.generalDict[id];
		}
		getGeneralName(id) {
			return this.getGeneral(id) || "";
		}
	};
	var RoguelikeDifficultyVo = class {
		difID = 0;
		bdif = 0;
		sdif = 0;
		bdesc = "";
		preID = 0;
		bdifname = "";
		sdifname = "";
		diflv = 0;
		seasonID = 0;
	};
	var ROGUE_LEVEL_KEYS = [
		"",
		"_ZD",
		"_KN",
		"_EM",
		"_LY"
	];
	var REWARD_QUALITY_NAMES = [
		"随机",
		"普通",
		"稀有",
		"史诗",
		"传说"
	];
	var CARD_SUBTYPE_NAMES = {
		6: "火杀",
		7: "雷杀",
		11: "冰杀",
		12: "闪闪"
	};
	var CHOICE_REWARD_TYPE_NAMES = {
		2: "战法",
		3: "技能",
		4: "手牌",
		5: "装备"
	};
	var RoguelikeConfig = class RoguelikeConfig extends ConfigBase {
		originData = null;
		difficultDict = new Map();
		bigDiffDic = new Map();
		shopDict = new Map();
		levelDict = new Map();
		adventureResultDict = new Map();
		fightDict = new Map();
		adventures = new Map();
		text = new Map();
		rewardGroupDict = new Map();
		chapterDict = new Map();
		chapterPlaceDict = new Map();
		generalDict = new Map();
		season = 0;
		constructor() {
			super("Roguelike_json");
			this.FileName = "hd_roguelike";
		}
		static GetInstance() {
			if (this.instance == null) this.instance = new RoguelikeConfig();
			return this.instance;
		}
		clearRuntimeMaps() {
			this.difficultDict.clear();
			this.bigDiffDic.clear();
			this.shopDict.clear();
			this.levelDict.clear();
			this.adventureResultDict.clear();
			this.fightDict.clear();
			this.adventures.clear();
			this.text.clear();
			this.rewardGroupDict.clear();
			this.chapterDict.clear();
			this.chapterPlaceDict.clear();
			this.generalDict.clear();
			this.season = 0;
		}
		getPlot(id) {
			const plot = this.shopDict.get(String(id));
			return plot ? this.resolvePlot(plot) : plot;
		}
		getCity(id) {
			return this.levelDict.get(String(id));
		}
		getChapter(seasonId, chapterId) {
			return this.chapterDict.get(`${seasonId}-${chapterId}`);
		}
		getChapterBoss(seasonId, chapterData) {
			const chapter = this.getChapter(seasonId, chapterData?.chapterId);
			if (!chapter) return;
			const bossLocation = chapterData.locations?.find((location) => String(location.location) === String(chapter.bosslocation));
			if (!bossLocation) return;
			const fight = this.getFight(bossLocation.event);
			if (!fight) return;
			return {
				chapter,
				event: bossLocation.event,
				fight
			};
		}
		getChoice(id) {
			const choice = this.adventureResultDict.get(String(id));
			return choice ? this.resolveChoice(choice) : choice;
		}
		getFight(id) {
			const fight = this.fightDict.get(String(id));
			if (fight) return this.normalizeFight(fight);
			const generals = this.getGeneralGroup(id);
			return generals ? this.normalizeFight({
				fightID: id,
				generals
			}) : void 0;
		}
		getAdventure(id) {
			return this.adventures.get(String(id));
		}
		getReward(id) {
			return this.rewardGroupDict.get(String(id));
		}
		getRewardText(id) {
			const reward = this.getReward(id);
			if (!reward) return "";
			if (reward.name) return reward.name;
			return this.formatRewardGroup(reward);
		}
		getGeneralGroup(id) {
			return this.generalDict.get(String(id));
		}
		parse(data) {
			if (!data) return;
			this.initAbbreviation(data.root?.abbreviation);
			this.decodeGenerals(data);
			this.data = data;
			const root = data.Root || {};
			this.originData = root;
			this.clearRuntimeMaps();
			this.season = root.Roundid?.[root.Roundid.length - 1]?.useSeason || 0;
			this.initDifficulties(root.DifficultySelection);
			this.initText(root.Text);
			this.initChapterPlaces(root.Chapter);
			this.initCities(root.Level);
			this.initRewards(root.RewardGroup, root.Other);
			this.initTactics(root.Tactics);
			this.initSpellPlots(root.Spell);
			this.initCardPlots(root.Card);
			this.initAdventures(root.Adventure);
			this.initGeneralGroups(root.General);
			this.initFights(root.Fight);
			this.initChoices(root.Choose);
		}
		initDifficulties(difficulties) {
			for (const data of difficulties || []) {
				if (!data) continue;
				const info = Object.assign(new RoguelikeDifficultyVo(), data);
				const sessionId = info.seasonID;
				if (sessionId != this.season) continue;
				this.difficultDict.set(String(info.difID), info);
				const bigKey = `${sessionId}_${info.bdif}`;
				if (!this.bigDiffDic.has(bigKey)) this.bigDiffDic.set(bigKey, []);
				this.bigDiffDic.get(bigKey).push(info);
			}
		}
		initText(texts) {
			for (const { ID, text } of texts || []) this.text.set(String(ID), text);
		}
		initChapterPlaces(chapters) {
			for (const chapterData of chapters || []) {
				const { seasonID, uniqueID, chapter, cityName, bosslocation, location } = chapterData;
				this.chapterDict.set(`${seasonID}-${uniqueID}`, chapterData);
				const placeName = `${seasonID}-${chapter}${cityName}`;
				for (const locationId of location?.split(";") || []) this.chapterPlaceDict.set(String(locationId), placeName);
				this.chapterPlaceDict.set(String(bosslocation), `${placeName}BOSS`);
			}
		}
		initCities(levels) {
			for (const level of levels || []) {
				const city = this.parseCity(level);
				this.levelDict.set(String(city.cityID), city);
			}
		}
		parseCity(level) {
			const cityID = level.cityID || 0;
			const cityPos = this.parseCoordinate(level.citycoordinate);
			const [x, y] = cityPos;
			const eventFightKeys = this.splitIds(level.eventfight).map((fightKey) => String(fightKey).slice(-3));
			const eventfights = eventFightKeys.map(Number);
			const cityName = level.cityname || "";
			return {
				cityID,
				CityID: cityID,
				cityName,
				CityName: cityName,
				cityPos,
				CityPos: cityPos,
				citypic: level.citypic || "",
				eventfights,
				Eventfights: eventfights,
				eventFightKeys,
				eventfight: eventfights[0] || 0,
				Eventfight: eventfights[0] || 0,
				universalfight: level.universalfight || "",
				startShow: level.startshow == 1,
				StartShow: level.startshow == 1,
				scene: level.scene || "",
				spell: level.scenespell,
				desc: level.scenesDesc,
				cp: this.chapterPlaceDict.get(String(cityID)),
				x,
				y: -y,
				boss: level.startshow,
				name: cityName || this.getCityNameFromPic(level.citypic)
			};
		}
		parseCoordinate(coordinate) {
			return String(coordinate || "0,0").split(",").map(Number);
		}
		getCityNameFromPic(citypic) {
			return citypic?.replace(/^city_([0-9]+)_(.+?)(?:\.png)?$/, (_, number, name) => number + name);
		}
		initRewards(rewardGroups, others) {
			for (const otherReward of others || []) {
				const reward = this.parseOtherReward(otherReward);
				this.rewardGroupDict.set(String(reward.id), reward);
			}
			for (const rewardGroup of rewardGroups || []) {
				const reward = this.parseRewardGroup(rewardGroup);
				this.rewardGroupDict.set(String(reward.id), reward);
			}
		}
		parseOtherReward({ reward, rewardname }) {
			return {
				id: reward || 0,
				rewardID: reward || 0,
				name: rewardname || ""
			};
		}
		parseRewardGroup(rewardGroup) {
			return {
				id: rewardGroup.reward || 0,
				rewardID: rewardGroup.reward || 0,
				allreward: rewardGroup.allreward || "",
				rewardIcon: rewardGroup.rewardicon || "",
				toppic: rewardGroup.toppic || "",
				goodsId: rewardGroup.goods || 0,
				quality: rewardGroup.quality || 0,
				rewarddesc: rewardGroup.rewarddesc || "",
				rewarditem: rewardGroup.rewarditem || "",
				random: rewardGroup.random || 0,
				showpic: rewardGroup.showpic || "",
				pra1: rewardGroup.pra1 || 0,
				pra2: rewardGroup.pra2 || 0,
				type: rewardGroup.type || 0,
				abandonmoney: rewardGroup.abandonmoney || 0
			};
		}
		formatRewardGroup({ rewarddesc, allreward, abandonmoney }) {
			return (abandonmoney ? `${abandonmoney}铜币/` : "") + String(allreward || "").split(";").flatMap((reward) => reward.split(",")).map((quality) => REWARD_QUALITY_NAMES[quality]).join("/") + String(rewarddesc || "").replace("多选一", "自选");
		}
		initTactics(tactics) {
			for (const tactic of tactics || []) this.shopDict.set(String(tactic.plot), {
				source: "tactic",
				...tactic
			});
		}
		initSpellPlots(spells) {
			for (const spell of spells || []) this.shopDict.set(String(spell.id), {
				source: "spell",
				...spell
			});
		}
		initCardPlots(cards) {
			for (const card of cards || []) this.shopDict.set(String(card.id), {
				source: "card",
				...card
			});
		}
		decodeGenerals(roge) {
			if (!roge.Root?.General) return;
			roge.Root.General = roge.Root.General.map((general) => this.decodeAbbreviatedObject(general));
		}
		initAdventures(adventures) {
			for (const adventure of adventures || []) this.adventures.set(String(adventure.ID), this.parseAdventure(adventure));
		}
		parseAdventure(adventure) {
			const id = adventure.ID || 0;
			const textIds = this.splitIds(adventure.text);
			return {
				id,
				ID: id,
				chapname: adventure.chapname || "",
				duration: adventure.duration || 0,
				text: adventure.text || "",
				textIds,
				helptext: String(adventure.helptext || 0),
				showrole: adventure.showrole || "",
				mirror: adventure.mirror || 0,
				general: adventure.general,
				words: adventure.words,
				options: this.parseAdventureOptions(adventure)
			};
		}
		parseAdventureOptions(adventure) {
			const options = [];
			for (let index = 1; index < 10; index++) {
				const option = adventure["option" + index];
				const effect = adventure["effect" + index];
				if (!option || !effect) break;
				options.push({
					option,
					effect,
					effecttext: adventure["effecttext" + index] || 0,
					effectvalue: adventure["effectvalue" + index] || ""
				});
			}
			return options;
		}
		getText(textId) {
			if (textId == "9998") return "";
			return this.text.get(String(textId)) ?? textId;
		}
		initGeneralGroups(generals) {
			for (const generalData of generals || []) {
				const general = this.parseGeneral(generalData);
				const groupId = general.generalgroup;
				const groupKey = String(groupId);
				if (!this.generalDict.has(groupKey)) this.generalDict.set(groupKey, []);
				this.generalDict.get(groupKey).push(general);
			}
		}
		parseGeneral(general) {
			const generalgroup = general.generalgroup || 0;
			const generalID = general.generalID || 0;
			const generalname = String(general.generalname || "").replaceAll("&", "");
			const jumpStage = this.parseGeneralJumpStage(general.JumpStage);
			const growdouble = this.parseGeneralRatio(general.growdouble);
			const growshowdouble = this.parseGeneralRatio(general.growshowdouble);
			const diffdouble = this.parseGeneralRatio(general.diffdouble);
			const deleteSpell = this.splitIds(general.deletespell).map(Number);
			const inStage = general.inStage || 0;
			const hasNextStage = inStage > 0 && jumpStage.id > 0;
			const isboss = general.isboss == 1;
			return {
				generalgroup,
				generalID,
				generalname,
				generalskin: general.generalskin || 0,
				Generalskin: general.generalskin || 0,
				generalcounty: general.generalcounty || 0,
				Generalcounty: general.generalcounty || 0,
				growdouble,
				growshowdouble,
				diffdouble,
				hp: general.hp || 0,
				Hp: general.hp || 0,
				maxhp: general.maxhp || 0,
				MaxHp: general.maxhp || 0,
				armor: general.armor || 0,
				Armor: general.armor || 0,
				maxarmor: general.maxarmor || 0,
				Maxarmor: general.maxarmor || 0,
				getarmor: general.getarmor || 0,
				draw: general.draw || 0,
				DrawCnt: general.draw || 0,
				cardnum: general.cardnum || 0,
				CardNum: general.cardnum || 0,
				exshatimes: general.exshatimes || 0,
				ExShaTimes: general.exshatimes || 0,
				otherad: general.otherad || 0,
				Otherad: general.otherad || 0,
				isboss,
				deleteSpell,
				JumpStage: general.JumpStage || "",
				jumpStage,
				jumpStageId: jumpStage.id,
				JumpstageId: jumpStage.id,
				jumpStageIndex: jumpStage.index,
				JumpstageIndex: jumpStage.index,
				inStage,
				InStage: inStage,
				hasNextStage,
				HasNextStage: hasNextStage,
				hide: general.hide,
				Hide: general.hide,
				GeneralRank: general.GeneralRank || 0,
				...this.copyGeneralLevelFields(general)
			};
		}
		parseGeneralRatio(value) {
			return value != null ? value / 100 : 1;
		}
		parseGeneralJumpStage(jumpStage) {
			const [rawNextGroupId, rawIndex] = this.splitIds(jumpStage);
			if (!rawNextGroupId) return {
				raw: "",
				id: 0,
				index: 0
			};
			let nextGroupId = rawNextGroupId;
			if (String(nextGroupId).startsWith("2066")) nextGroupId -= 2e4;
			return {
				raw: jumpStage || "",
				id: Number(nextGroupId) || 0,
				index: Number(rawIndex) || 0
			};
		}
		copyGeneralLevelFields(general) {
			const fields = {};
			for (const levelKey of ROGUE_LEVEL_KEYS) {
				fields["getspell" + levelKey] = general["getspell" + levelKey] || "";
				fields["getzhanfa" + levelKey] = general["getzhanfa" + levelKey] || "";
				fields["carddesc" + levelKey] = general["carddesc" + levelKey] || "";
				fields["equip" + levelKey] = general["equip" + levelKey] || "";
			}
			return fields;
		}
		resolvePlot(plot) {
			if (plot.source == "tactic") return {
				name: plot.plotname.replaceAll("·", ""),
				desc: plot.plotdesc.replaceAll(" ", ""),
				school: plot.school,
				money: plot.money,
				level: plot.level,
				type: 2
			};
			if (plot.source == "spell") {
				const spell = SkillsConfig.GetInstance().getSpell(plot.spellid);
				return {
					name: spell?.name,
					desc: spell?.desc,
					spellid: plot.spellid,
					money: plot.money,
					level: plot.level,
					type: 3
				};
			}
			if (plot.source == "card") {
				const card = CardConfig.GetInstance().getCard(plot.cardid);
				if (!card) return void 0;
				return {
					name: CARD_SUBTYPE_NAMES[card.subType] ?? card.name,
					desc: card.desc,
					color: card.color,
					number: card.number,
					money: plot.money,
					level: plot.level,
					type: 4 + plot.isequip,
					rType: (card.type * 10 + card.subType) * 100 + plot.isequip
				};
			}
			return plot;
		}
		createGeneralInfo(general) {
			return {
				general: general.generalname,
				hp: general.hp,
				maxhp: general.maxhp,
				card: general.cardnum,
				draw: general.draw,
				sha: 1 + general.exshatimes,
				armor: general.armor,
				getarmor: general.getarmor,
				...general.next ? { next: general.next.generalname } : {}
			};
		}
		splitIds(value, separator = ";") {
			return value ? String(value).split(separator) : [];
		}
		initFights(fights) {
			for (const fight of fights || []) this.fightDict.set(String(fight.fightID), fight);
		}
		normalizeFight(fight) {
			const normalizedFight = {
				...fight,
				generals: (fight.generals ?? this.getGeneralGroup(fight.Ggroup) ?? []).map((general) => this.cloneFightGeneral(general)).filter(Boolean),
				fight: "",
				lost: ""
			};
			this.markStartGeneral(normalizedFight);
			this.linkFightGenerals(normalizedFight);
			normalizedFight.get = this.formatFightRewards(fight);
			normalizedFight.text = this.getText(fight.text);
			normalizedFight.name = this.getText(fight.name);
			return normalizedFight;
		}
		cloneFightGeneral(general, used = new Set()) {
			if (!general || used.has(general)) return void 0;
			used.add(general);
			const nextGroup = general.jumpStageId ? this.getGeneralGroup(general.jumpStageId) : void 0;
			const nextGeneral = nextGroup?.[general.jumpStageIndex - 1] ?? nextGroup?.[0];
			const clonedGeneral = { ...general };
			if (nextGeneral) clonedGeneral.next = this.cloneFightGeneral(nextGeneral, used);
			clonedGeneral.info = this.createGeneralInfo(clonedGeneral);
			return clonedGeneral;
		}
		markStartGeneral(fight) {
			if (!fight.startnum) return;
			const startGeneral = fight.generals.find((general) => general.generalID == fight.startnum);
			if (startGeneral) startGeneral.start = true;
		}
		linkFightGenerals(fight) {
			fight.generals.forEach((general, index, generals) => {
				this.linkFightGeneral(fight, general, 1, index == generals.length - 1);
			});
		}
		linkFightGeneral(fight, general, stage, isLastGeneral = false) {
			if (!general) return;
			fight.fight += this.infoStr(general.info);
			fight.lost += (general.start ? "[先手]" : "") + general.generalname;
			if (general.next) {
				fight.lost += ">";
				general.next.stage = stage;
				general.next.info.pre = general.generalname;
				fight.generals.push(general.next);
				this.linkFightGeneral(fight, general.next, stage + 1, isLastGeneral);
			} else if (!isLastGeneral) {
				fight.fight += "+";
				fight.lost += " ";
			}
		}
		formatFightRewards(fight) {
			if (!fight.itemgroup && !fight.rewarditem && !fight.reward) return "";
			return [
				...fight.itemgroup ? [`${fight.itemgroup}铜币`] : [],
				...this.splitIds(fight.rewarditem),
				...this.splitIds(fight.reward)
			].map((rewardId, index) => index === 0 && fight.itemgroup ? rewardId : this.getRewardText(rewardId)).join("\n");
		}
		initChoices(choices) {
			for (const choice of choices || []) this.adventureResultDict.set(String(choice.effectID), choice);
		}
		resolveChoice(choice) {
			if (choice.type == 7) return this.resolveFightChoice(choice);
			if (choice.type == 3 && choice.event1 == "2") return { get: "营地" };
			return {
				lost: this.formatLostItem(choice),
				get: this.formatGetItem(choice)
			};
		}
		resolveFightChoice(choice) {
			return this.getFight(choice.event1);
		}
		formatLostItem(choice) {
			const lost = this.item(choice.lostitem, choice.lostnum, choice.effectID);
			return lost ? "失去 " + lost : lost;
		}
		formatGetItem(choice) {
			const get = this.item(choice.getitem, choice.getnum, choice.effectID);
			return get && choice.showitem ? get.replace("随机", "特定") : get;
		}
		item(id, num) {
			if (!id) return "";
			if (String(id).includes(",")) return this.formatQualityReward(id);
			if (this.getReward(id)) return (num > 1 ? num : "") + this.getRewardText(id);
			const plot = this.getPlot(id);
			if (plot) return plot.name;
			if (this.getGeneralGroup(id)) return this.formatGeneralGroupReward(id);
			return (this.originData?.Card || []).find((card) => card.id == id)?.name;
		}
		formatQualityReward(id) {
			const [type, quality] = String(id).split(",");
			return REWARD_QUALITY_NAMES[quality] + CHOICE_REWARD_TYPE_NAMES[type];
		}
		formatGeneralGroupReward(groupId) {
			return this.getGeneralGroup(groupId).map((general) => general.generalname).join("\n");
		}
		infoStr({ general, hp, maxhp, card, draw, sha, next, pre }) {
			return (pre ? ">" : "") + general + hp + (maxhp !== hp ? "/" + maxhp : "") + "血" + card + "牌摸" + draw + "杀" + sha + (next ? ">" : "");
		}
		decodeAbbreviatedObject(obj) {
			if (typeof obj !== "object") return obj;
			const decoded = {};
			for (const [shortKey, value] of Object.entries(obj)) {
				const longKey = this.shortToLongObj[shortKey] || shortKey;
				decoded[longKey] = value;
			}
			return decoded;
		}
	};
	var SpellExtendConfig = class SpellExtendConfig extends ConfigBase {
		PeiXiuBonus = new Map();
		PeiXiuCellDic = new Map();
		PeiXiuPresetRoutes = new Map([
			[1, [[
				4,
				2,
				3,
				2,
				3
			]]],
			[2, [
				[
					3,
					2,
					1,
					2
				],
				[
					2,
					1,
					3,
					2,
					1
				],
				[
					4,
					1,
					2,
					3,
					2
				]
			]],
			[3, [[
				3,
				1,
				2,
				4,
				3,
				2
			], [
				3,
				3,
				2,
				1,
				4,
				2
			]]],
			[4, [[
				1,
				3,
				2,
				4,
				1
			], [
				3,
				2,
				4,
				1,
				1
			]]],
			[5, [[
				3,
				1,
				2,
				4,
				3
			]]],
			[6, [[
				1,
				3,
				2,
				4,
				2
			]]],
			[7, [
				[
					4,
					3,
					1,
					1,
					3,
					2
				],
				[
					3,
					2,
					4,
					3,
					1,
					1
				],
				[
					1,
					3,
					2,
					4,
					3,
					1
				]
			]],
			[8, [[
				1,
				4,
				3,
				2,
				1
			], [
				2,
				1,
				4,
				1,
				3
			]]],
			[9, [
				[
					1,
					3,
					4,
					1,
					4,
					1
				],
				[
					3,
					4,
					2,
					1,
					4,
					1
				],
				[
					4,
					1,
					3,
					2,
					1,
					4,
					3,
					4
				]
			]],
			[10, [[
				1,
				4,
				3,
				4,
				1,
				2
			], [
				4,
				1,
				2,
				1,
				4,
				3
			]]],
			[11, [[
				1,
				2,
				3,
				2,
				3
			]]],
			[12, [[
				3,
				2,
				3,
				1,
				4,
				2
			]]],
			[13, [[
				3,
				2,
				3,
				2,
				4,
				3,
				4
			]]],
			[14, [[
				2,
				1,
				4,
				3
			]]],
			[15, [[
				2,
				1,
				2,
				1,
				3,
				1,
				4
			], [
				2,
				1,
				2,
				1,
				1,
				4,
				2,
				3
			]]],
			[16, [[
				4,
				3,
				2,
				4,
				1
			]]]
		]);
		constructor() {
			super("SpellExtend_json");
			this.FileName = "cha_spellextend";
		}
		static GetInstance() {
			if (this.instance == null) this.instance = new SpellExtendConfig();
			return this.instance;
		}
		parse(data) {
			if (!data) return;
			this.originData = data;
			this.PeiXiuBonus.clear();
			this.PeiXiuCellDic.clear();
			this.PingJianDic.clear();
			this.initPeiXiuBonus();
			this.initPeiXiuCellData();
			this.initPingJianData();
		}
		initPeiXiuBonus() {
			const rewards = this.originData?.PXreward;
			if (!rewards?.length) return;
			for (const reward of rewards) this.PeiXiuBonus.set(Number(reward.ID), reward);
		}
		initPeiXiuCellData() {
			const cells = this.originData?.PXcell;
			if (!cells?.length) return;
			for (const cell of cells) this.PeiXiuCellDic.set(Number(cell.cellID), cell);
		}
		PingJianDic = new Map();
		initPingJianData() {
			const XSPJ = this.originData?.XSPJ;
			if (!XSPJ) return;
			for (const pj of XSPJ) this.PingJianDic.set(Number(pj.id), pj);
		}
	};
	var retainedLogicMessages = new Set([
		"ClientLoginRep",
		"ClientUserDataCounterNtf",
		"SmsgUpdateTaskListToClient",
		"ClientGuildMemberChangeNtf",
		"SsClientVersionNtf",
		"MsgReconnectGame",
		"MsgReconnectGameHand",
		"MsgHeartAliveRep",
		"decodeGameRecordInitInfo",
		"ClientBindKeyRep",
		"decodeSyncGameDataEvent",
		"ClientUserbaseinfoRep",
		"ClientUserdetailRep",
		"decodeSSCChatmsgNtf",
		"decodeClientActSysBroadMsgListResp",
		"CClientGameRewardPointNTF",
		"ClientGeneralSkinRep",
		"ClientChestOpenReplaceInfoNtf",
		"decodeServerGeneralWishPoolDataResp",
		"decodeServerDrawGeneralWishResp",
		"decodeServerSkinWishPoolDataResp",
		"decodeRogueLikeDataSync",
		"ClientActivitysetDataRep",
		"decodeRougeBaseInfoRep",
		"ClientTableinfoRep",
		"MsgGameShowFigure",
		"decodeGsClientUserSeatFlagNtf",
		"GsCModifyUserseatNtf",
		"GsCUpdateRoleDataNtf",
		"MsgGameOver",
		"ClientLeavetableRep",
		"MsgGamePlayCardNtf",
		"SmsgGameSetCharacter",
		"GsCGuoZhanSetCharacter",
		"GsCFirstPhaseRole",
		"MsgGameTurnNtf",
		"GsCGamephaseNtf",
		"GsCUpdateRoleDataExNtf",
		"MsgGameRoundNtf",
		"ClientRecommendShopItemRep",
		"ClientModifyTblsetingNtf",
		"MsgGamePlayerShowStatusNtf",
		"GsClientLookonTerminationNtf",
		"ClientLeavepageNtf",
		"GsCUpdateHpNtf",
		"GsCTriggerSpellNew",
		"ClientHappyGetFriendHandcardRep",
		"MsgNtfUseCardType",
		"PubGsCUseCard",
		"PubGsCUseSpell",
		"GsCRoleOptTargetNtf",
		"CGsRoleSpellOptRep",
		"PubGsCMoveCard",
		"decodeGameDealPileTopCardList"
	]);
	function isRetainedLogicMessage(className) {
		return retainedLogicMessages.has(className);
	}
	var POWER_SLOGAN_TEXTS = new Set([
		"中原人杰地灵，天下归心！",
		"一统中原，天下归心！",
		"赴此雄途，一统山河！",
		"对酒当歌，人生几何！",
		"周公吐哺，天下归心。",
		"雄踞北方，睥睨天下！",
		"兵锋四向，所向披靡！",
		"势贯长虹，锐不可当！",
		"魏武挥鞭，龙骧虎战！",
		"魏风烈烈，霸业千秋！",
		"枕山河之固，展霸业鸿图！",
		"执戟兴邦，志在八方！",
		"魏骑驰骋，踏破山河！",
		"枕山河之固，扬魏武雄风！",
		"魏德昭彰，恩威并施！",
		"志在魏邦，雄图万里！",
		"战合肥，破成都，胜者为王！",
		"外驱胡虏，内平吴蜀！",
		"魏武藏奇略，霸业定乾坤！",
		"诸公半虎狼，魏旗不留藏!",
		"长驱蹈匈奴，左顾凌鲜卑！",
		"扇挥白羽迥，甲锁黄金明！",
		"魏光璀璨耀星河",
		"魏恩广布润人心",
		"护魏山河，霸业千秋！",
		"舳舻千里，旌旗蔽空",
		"受禅汉庭，魏起征程！",
		"奇谋鬼才，算无遗策！",
		"魏威如岳，气吞山河！",
		"大魏雄师，势不可挡！",
		"匡扶汉室，入主中原",
		"忠义为先，蜀汉必兴！",
		"鞠躬尽瘁，死而后已！",
		"惟贤惟德，方能匡复汉室！",
		"能进能退，方能百战不殆！",
		"蜀风烈烈，其志昭昭！",
		"天地英雄气，千秋尚凛然",
		"蜀道崎岖，壮志不屈！",
		"蜀锦为裳，剑指北方！",
		"血染征袍，荡涤乱世！",
		"汉业兴亡惟我在！",
		"蜀汉精忠，义贯长虹！",
		"壮志盈怀，忠义为先！",
		"蜀汉英魂，壮志凌云！",
		"蜀汉兴邦，志在四方",
		"犯我大吴疆土，虽远必诛",
		"上有天堂，下有苏杭！",
		"羽扇纶巾，计定天下！",
		"何人敢犯大吴疆土",
		"赴汤蹈火，在所不辞！",
		"犯大吴疆土者，吾必击而破之！",
		"江东子弟，何惧于天下！",
		"天下英雄谁敌手？",
		"英雄何不带吴钩！",
		"东吴水师，横行江海！",
		"吴钩似霜，斩破千障！",
		"吴营谋深，弹指乾坤！",
		"天险固垒，欲攻则锐！",
		"智谋如渊，踏浪焚天！",
		"江东子弟多才俊，谁怕！"
	]);
	var HALL_CHAT_REPEAT_WINDOW = 15 * 1e3;
	var hallChatRepeatMap = new Map();
	var BLOCKED_CHAT_CONTENT_PATTERN = /((?:桃|烧)[bB8]|桃花|鲜花|菜篮子|0\.5(?:一|个)|女大(?:学生|妹妹)?|可[约玥]|福利|交友|进[群裙]|加[群裙]|群聊|裙聊|私聊|绿泡泡|[加嘉家].{0,2}[vV微薇].{0,2}[心芯新]|开放啪|代练|代打|陪玩|接单|带打|包上分|上分|(?:出|卖|收|回收).{0,3}号|成品号|收[^徒]*$|[帮代带].*[玩练打]|出.{0,3}的|[加家+＋十].{0,3}我)/;
	function normalizeHallChatMsg(text) {
		if (typeof text != "string" || !text) return "";
		return text.normalize("NFKC").toLowerCase().replace(/#[0-9]+/g, "").replace(/[0-9]+/g, "").replace(/[ \t\r\n\u00a0❤♥♡❥ⅤⅴvVⅠⅰiI丨|]/g, "").replace(/[.,，。!！?？:：;；'"“”‘’_\-+＋=~～*＊/\\()[\]（）【】<>《》]/g, "");
	}
	function isPurePlaceholderChatMsg(text) {
		if (typeof text != "string" || !text) return false;
		const cleaned = text.replace(/\s/g, "");
		if (!cleaned) return false;
		return /^[:：=＝\-—_·.。•＊*#■□▢▣▤▥▦▧▨▩▪▫◆◇◈◼◻◾◽█▌▐▓▒░]+$/.test(cleaned);
	}
	function shouldBlockHallChat({ ProtoObj, chatMsg, channel, hallChatRepeatBlocked }) {
		if (ProtoObj.Channel == 2 && chatMsg && POWER_SLOGAN_TEXTS.has(chatMsg)) return true;
		if (ProtoObj.chatMsg?.startsWith("oldback@") || ProtoObj.MsgType == 26 || ProtoObj.MsgKind == 2) return true;
		if (channel == 7 && (ProtoObj.officeLevel == null || ProtoObj.officeLevel <= 6 || isPurePlaceholderChatMsg(chatMsg)) || hallChatRepeatBlocked) return true;
		return BLOCKED_CHAT_CONTENT_PATTERN.test(ProtoObj.chatMsg || "");
	}
	function updateHallChatRepeatState(chatMsg, channel) {
		if (channel != 7 || !chatMsg) return false;
		const key = normalizeHallChatMsg(chatMsg);
		if (!key) return false;
		const now = Date.now();
		const prev = hallChatRepeatMap.get(key);
		let blocked = false;
		if (prev && now - prev.time <= HALL_CHAT_REPEAT_WINDOW) {
			prev.time = now;
			prev.count += 1;
			blocked = prev.count >= 3;
		} else hallChatRepeatMap.set(key, {
			time: now,
			count: 1
		});
		if (hallChatRepeatMap.size > 200) {
			for (const [name, item] of hallChatRepeatMap) if (now - item.time > HALL_CHAT_REPEAT_WINDOW) hallChatRepeatMap.delete(name);
		}
		return blocked;
	}
	function handleChatMessage(msg, ProtoObj) {
		if (!ProtoObj) return;
		if (ProtoObj.scene == 11) ProtoObj.scene = 2;
		const chatMsg = ProtoObj.chatMsg || ProtoObj.ChatMsg || "";
		const channel = ProtoObj.Channel || ProtoObj.channel;
		if (shouldBlockHallChat({
			ProtoObj,
			chatMsg,
			channel,
			hallChatRepeatBlocked: updateHallChatRepeatState(chatMsg, channel)
		})) {
			delete msg.data.protoObj;
			return;
		}
	}
	function handleBroadMsg(ProtoObj) {
		if (!ProtoObj) return;
		if (Array.isArray(ProtoObj.msgList)) ProtoObj.msgList.length = 0;
	}
	function readDebugLogSwitch() {
		let rawValue;
		try {
			if (typeof localStorage === "undefined") return false;
			rawValue = localStorage.getItem("DEBUG_LOG_SWITCH");
		} catch {
			return false;
		}
		if (rawValue === null) return false;
		try {
			return Boolean(JSON.parse(rawValue));
		} catch {
			return false;
		}
	}
	function isLoggerEnabled() {
		return Boolean(readDebugLogSwitch());
	}
	function createLogger(scope) {
		const prefix = `[DXC][${scope}]`;
		const print = (method, args) => {
			if (!isLoggerEnabled()) return;
			(console[method] || console.info).call(console, prefix, ...args);
		};
		return {
			get enabled() {
				return isLoggerEnabled();
			},
			debug(...args) {
				print("debug", args);
			},
			info(...args) {
				print("info", args);
			},
			warn(...args) {
				print("warn", args);
			},
			error(...args) {
				print("error", args);
			},
			group(label, ...args) {
				if (!isLoggerEnabled()) return;
				(console.groupCollapsed || console.group || console.info).call(console, `${prefix} ${label}`, ...args);
			},
			groupEnd() {
				if (!isLoggerEnabled()) return;
				console.groupEnd?.();
			}
		};
	}
	var trackerLogger = createLogger("tracker");
	var ORDER_LABELS = [
		"",
		"一",
		"二",
		"三",
		"四",
		"五",
		"六",
		"七",
		"八"
	];
	function getDisplayIdLabel(displayID, orderLabels = ORDER_LABELS) {
		return orderLabels[displayID] || String(displayID);
	}
	function formatPlayerSeatLabel(player, options = {}) {
		const orderLabel = `${getDisplayIdLabel(player.fixedViewId || 1, options.orderLabels)}号位`;
		const getGeneralName = options.getGeneralName ?? getConfiguredGeneralName;
		const generalNames = player.generals.map((generalID) => getGeneralName(generalID)).filter((name) => Boolean(name));
		return `${generalNames.length > 0 ? generalNames.join(" ") : orderLabel}|${orderLabel}`;
	}
	function getConfiguredGeneralName(generalID) {
		return CharacterConfig.GetInstance().getGeneralName(generalID);
	}
	var GameState = class {
		isRecord = false;
		isGameStart = false;
		isPassed = true;
		currentGameKey = null;
		recordMatchName = null;
		stateStore = new Map();
		stateStoreView = this.stateStore;
		needShowName = false;
		myGenerals = [];
		camps = [];
		zhanfaSet = new Set();
		lifecycleListener = null;
		generalChangeListener = null;
		constructor({ orderLabels = ORDER_LABELS } = {}) {
			this.orderLabels = orderLabels;
			this.room = null;
			this.reset();
		}
		resetSessionState() {
			this.turn = 0;
			this.round = 0;
			this.phase = 0;
			this.currentID = void 0;
			this.isRecord = false;
			this.isGameStart = false;
			this.isPassed = true;
			this.clearStateStore();
			this.resetConfigHandCards();
		}
		bindRoom(room) {
			const nextRoom = room ?? null;
			if (nextRoom !== this.room) this.clearStateStore();
			this.room = nextRoom;
			if (!nextRoom) {
				this.resetRoomState();
				return;
			}
			this.syncRoomSeats(nextRoom);
		}
		get myID() {
			return this.room?.mySeatID ?? void 0;
		}
		getCurrentTimestamp() {
			return {
				turn: this.turn ?? 0,
				round: this.round ?? 0,
				phase: this.phase ?? 0
			};
		}
		resetRoomState() {
			this.seatIDs = [];
			this.orderIDs = [];
			this.myGenerals.length = 0;
			this.size = void 0;
			this.zhanfaSet.clear();
		}
		resetGameInfo() {
			this.currentGameKey = null;
			this.recordMatchName = null;
			this.resetModeState();
		}
		resetModeState() {
			this.isShanHeTu = false;
			this.isGuoZhan = false;
			this.isDouDiZhu = false;
			this.isRoguelike1v1 = false;
			this.isSWJG = false;
			this.isShenFen = false;
			this.isHuaiJiu = false;
			this.needShowName = false;
		}
		setGeneral(seatID, generalID, index = 0, _an = false) {
			if (generalID === void 0) return;
			const player = this.room?.getPlayer(seatID);
			if (!player) return;
			if (player.generals.length === 0) player.generals = Array(this.isGuoZhan ? 2 : 1).fill(0);
			player.generals[index] = generalID;
			if (seatID === this.myID) this.myGenerals[index] = generalID;
			this.generalChangeListener?.(player, this.orderLabels);
		}
		setGeneralChangeListener(listener) {
			this.generalChangeListener = listener;
		}
		setLifecycleListener(listener) {
			this.lifecycleListener = listener;
		}
		readState(scope, stateKey) {
			return this.stateStore.get(getStateStoreKey(scope, stateKey));
		}
		ensureState(scope, stateKey, createState) {
			const storeKey = getStateStoreKey(scope, stateKey);
			if (this.stateStore.has(storeKey)) return this.stateStore.get(storeKey);
			const state = createState();
			this.stateStore.set(storeKey, state);
			return state;
		}
		setState(scope, stateKey, state) {
			this.stateStore.set(getStateStoreKey(scope, stateKey), state);
		}
		deleteState(scope, stateKey) {
			this.stateStore.delete(getStateStoreKey(scope, stateKey));
		}
		getSpellState(spellID) {
			return this.readState("spell", spellID);
		}
		setSpellState(spellID, value) {
			this.setState("spell", spellID, value);
		}
		ensureSpellState(spellID, createState) {
			return this.ensureState("spell", spellID, createState);
		}
		deleteSpellState(spellID) {
			this.deleteState("spell", spellID);
		}
		syncRoomSeats(room = this.room) {
			if (!room) return;
			this.seatIDs = room.seatIDs.slice();
			this.size = room.size;
		}
		resetConfigHandCards() {
			this.configHandCards = [];
			this.configHandCardsMode = "all";
			this.configHandCardsRejected = false;
		}
		updateRecordInfo({ gameId, matchName }) {
			const gameKey = gameId ? getGameKey(gameId) : null;
			if (gameKey && gameKey !== this.currentGameKey) {
				this.resetGameInfo();
				this.currentGameKey = gameKey;
			}
			if (!matchName || matchName === this.recordMatchName) return;
			this.recordMatchName = matchName;
			this.applyRecordMode();
		}
		isCurrentGame(gameId) {
			return getGameKey(gameId) === this.currentGameKey;
		}
		isOtherGame(gameId) {
			return this.currentGameKey !== null && !this.isCurrentGame(gameId);
		}
		applyRecordMode() {
			const matchName = this.recordMatchName;
			if (!matchName) return;
			this.isShenFen = matchName.includes("身份演武");
			this.isHuaiJiu = matchName.includes("怀旧身份");
			this.isDouDiZhu = matchName.includes("斗地主");
			this.isRoguelike1v1 = matchName === "单骑无双";
			this.needShowName = this.isDouDiZhu || this.isRoguelike1v1 || matchName === "新欢乐排位" || matchName.includes("cmk");
			this.isShanHeTu = !this.needShowName && (/\[\d+\]$/.test(matchName) || matchName.includes("山河图"));
		}
		init() {
			this.resetGameInfo();
			this.beginPlayback();
		}
		beginPlayback() {
			this.resetSessionState();
			this.resetRoomState();
			this.resetModeState();
			this.applyRecordMode();
			this.isGameStart = true;
			this.isPassed = false;
			this.lifecycleListener?.({ type: "beginPlayback" });
		}
		end() {
			this.clearStateStore();
			this.resetGameInfo();
			if (this.isGameStart && !this.isPassed) {
				this.isRecord = false;
				this.isGameStart = false;
				this.isPassed = true;
				this.resetRoomState();
			}
		}
		start() {
			this.room?.seatIDs;
			this.room?.mySeatID;
			if (this.isGameStart) return;
			this.isGameStart = true;
			this.isPassed = false;
		}
		enter(round, seat) {
			const previousSeatID = this.currentID;
			if (round === 0) {
				if (!this.turn) this.start();
				this.currentID = seat;
				this.round++;
				this.phase = 0;
			} else this.phase++;
			this.lifecycleListener?.({
				type: "enter",
				round,
				previousSeatID
			});
		}
		setTurn(turn) {
			this.turn = turn;
			this.round = 0;
			this.lifecycleListener?.({ type: "turn" });
		}
		reset() {
			this.resetSessionState();
			this.resetRoomState();
			this.resetGameInfo();
		}
		clearStateStore() {
			this.stateStore.clear();
		}
	};
	function getGameKey(gameId) {
		return `${gameId.high >>> 0}:${gameId.low >>> 0}`;
	}
	function getStateStoreKey(scope, stateKey) {
		const numericKey = Number(stateKey);
		return `${scope}:${Number.isNaN(numericKey) ? String(stateKey) : String(numericKey)}`;
	}
	var Game = new GameState();
	var ACTIVE_CONFIG_ENTRIES = [
		[
			"padding",
			"PADDING",
			0
		],
		[
			"seatUISwitch",
			"SEAT_UI_SWITCH",
			true
		],
		[
			"rogueCitySwitch",
			"ROGUE_CITY_SWITCH",
			true
		],
		[
			"cardLabelSwitch",
			"CARD_LABEL_SWITCH",
			false
		],
		[
			"showNameSwitch",
			"SHOW_NAME_SWITCH",
			false
		],
		[
			"debugLogSwitch",
			"DEBUG_LOG_SWITCH",
			false
		],
		[
			"peiXiuMapSwitch",
			"PEIXIU_MAP_SWITCH",
			false
		],
		[
			"effectBlockSwitch",
			"EFFECT_BLOCK_SWITCH",
			false
		],
		[
			"blockKillEffectSwitch",
			"BLOCK_KILL_EFFECT_SWITCH",
			false
		],
		[
			"blockSkinStateSwitch",
			"BLOCK_SKIN_STATE_SWITCH",
			false
		],
		[
			"skipAdWindowSwitch",
			"SKIP_AD_WINDOW_SWITCH",
			true
		],
		[
			"skipPackageWindowSwitch",
			"SKIP_PACKAGE_WINDOW_SWITCH",
			false
		],
		[
			"blockMvpSettlementSwitch",
			"BLOCK_MVP_SETTLEMENT_SWITCH",
			false
		]
	];
	function createMemoryStorageAdapter(seed = {}) {
		const data = new Map(Object.entries(seed).map(([key, value]) => [key, JSON.stringify(value)]));
		return {
			getItem(key) {
				return data.has(key) ? data.get(key) : null;
			},
			setItem(key, value) {
				data.set(key, value);
			},
			removeItem(key) {
				data.delete(key);
			}
		};
	}
	function readStoredValue(storage, id, defaultValue) {
		let rawValue;
		try {
			rawValue = storage.getItem(id);
		} catch {
			return defaultValue;
		}
		if (rawValue == null) {
			writeStoredValue(storage, id, defaultValue);
			return defaultValue;
		}
		try {
			return JSON.parse(rawValue);
		} catch {
			writeStoredValue(storage, id, defaultValue);
			return defaultValue;
		}
	}
	function writeStoredValue(storage, id, value) {
		try {
			storage.setItem(id, JSON.stringify(value));
			return true;
		} catch {
			return false;
		}
	}
	function createConfigStore({ entries = ACTIVE_CONFIG_ENTRIES, storage = null, eventTarget = null, effects = {} } = {}) {
		const resolvedStorage = storage ?? createMemoryStorageAdapter();
		const configMetaMap = new Map(entries.map(([key, id, defaultValue]) => [key, {
			id,
			defaultValue
		}]));
		const initialData = Object.fromEntries(Array.from(configMetaMap.entries()).map(([key, { id, defaultValue }]) => [key, readStoredValue(resolvedStorage, id, defaultValue)]));
		return new Proxy(initialData, {
			get(target, property) {
				if (typeof property !== "string") return target[property];
				const meta = configMetaMap.get(property);
				if (!meta) return target[property];
				const latestValue = readStoredValue(resolvedStorage, meta.id, target[property]);
				target[property] = latestValue;
				return latestValue;
			},
			set(target, property, value) {
				if (typeof property !== "string") return false;
				const meta = configMetaMap.get(property);
				if (!meta) return false;
				const oldValue = target[property];
				if (oldValue === value) return true;
				if (!writeStoredValue(resolvedStorage, meta.id, value)) return false;
				target[property] = value;
				effects[property]?.(value);
				if (eventTarget && typeof CustomEvent !== "undefined") eventTarget.dispatchEvent(new CustomEvent("xc:config-change", { detail: {
					property,
					value,
					oldValue
				} }));
				return true;
			}
		});
	}
	function getBrowserStorage() {
		try {
			return typeof localStorage === "undefined" ? null : localStorage;
		} catch {
			return null;
		}
	}
	function getBrowserEventTarget() {
		return typeof window === "undefined" ? null : window;
	}
	var globalConfig = createConfigStore({
		storage: getBrowserStorage(),
		eventTarget: getBrowserEventTarget(),
		effects: { padding: (value) => {
			if (typeof window !== "undefined") window.padding = value;
		} }
	});
	var globalState = {
		inviteName: "",
		goods: [],
		lotteries: [],
		closeIframe: false,
		recGoods: {}
	};
	var rogueMap = {
		difficulty: 0,
		itemId: [],
		res: [],
		general: 0
	};
	var UI = {
		seatWidthPercent: .3,
		scoreFrameTotal: 10,
		scoreFrameIndex: 0,
		paddingLeft: 10,
		paddingRight: 15,
		paddingTop: 30,
		paddingBottom: 0,
		paddingLeftTopExtra: 0,
		selectStarted: false,
		leftRightTop: 16,
		stackCardAreaHeight: 0,
		stackCardAreaY: 0,
		MAX_SEAT_WIDTH: 149,
		inPopFirstTarget: false,
		unscaledWidth: 146,
		unscaledHeight: 172,
		MAX_HEIGHT: 180,
		MAX_WIDTH: 150,
		scale: 1,
		selfSeatUiUnscaledHeight: 178,
		rightBarWidth: 221,
		nativeSeatRects: [],
		gameRoundRect: null,
		seatUIs: [],
		cities: [],
		friendGeneral: 0,
		ORDER_LABELS: [
			"",
			"一",
			"二",
			"三",
			"四",
			"五",
			"六",
			"七",
			"八"
		]
	};
	function resetGameUIState() {
		UI.seatUIs = [];
		UI.friendGeneral = 0;
	}
	function applyGameStateEffects(game, event) {
		if (event.type === "turn") {
			game.deleteSpellState(3090);
			return;
		}
		if (event.type !== "enter" || event.round !== 0) return;
		if (event.previousSeatID === game.myID) {
			game.setSpellState("手到擒来", 0);
			game.setSpellState("多多益善", 0);
		}
		game.deleteSpellState(2143);
	}
	function shaCounter(game) {
		game.setSpellState("三板斧", (game.getSpellState("三板斧") || 0) + 1);
	}
	function useCounter(game) {
		game.setSpellState("手到擒来", (game.getSpellState("手到擒来") || 0) + 1);
	}
	function drawCounter(game, count) {
		game.setSpellState("神龙摆尾", (game.getSpellState("神龙摆尾") || 0) + count);
		game.setSpellState("多多益善", (game.getSpellState("多多益善") || 0) + 1);
	}
	var POSITION_TOP = 65280;
	var POSITION_RANDOM = 65282;
	function getProtocolInsertionIndex(position, cardCount) {
		if (typeof position !== "number" && typeof position !== "string" || typeof position === "string" && position.trim() === "") return null;
		const normalizedCardCount = Math.max(0, Math.floor(Number(cardCount) || 0));
		const normalizedPosition = typeof position === "string" ? position.trim().toLowerCase() : position;
		if (normalizedPosition === 65280 || normalizedPosition === "top") return normalizedCardCount;
		if (normalizedPosition === 0 || normalizedPosition === "bottom") return 0;
		if (normalizedPosition === 65282 || normalizedPosition === "random" || normalizedPosition === "any") return null;
		const insertionIndex = Number(position);
		if (!Number.isInteger(insertionIndex) || insertionIndex < 0 || insertionIndex > normalizedCardCount) return null;
		return insertionIndex;
	}
	function insertCardsAtProtocolPosition(orderedCards, cards, position) {
		const normalizedPosition = typeof position === "string" ? position.trim().toLowerCase() : position;
		if (normalizedPosition === 65280 || normalizedPosition === "top") {
			orderedCards.push(...cards);
			return true;
		}
		const insertionIndex = getProtocolInsertionIndex(position, orderedCards.length);
		if (insertionIndex === null) return false;
		orderedCards.splice(insertionIndex, 0, ...[...cards].reverse());
		return true;
	}
	function getMoveZone(endpoint) {
		if (endpoint.type === "public") return endpoint.zone;
		if (endpoint.type === "playerCandidates") return "player";
		return endpoint.type === "unresolved" ? null : endpoint.type;
	}
	function getMoveSeat(endpoint) {
		return endpoint.type === "player" ? endpoint.seatID : null;
	}
	function getMoveSubZone(endpoint) {
		return endpoint.type === "player" || endpoint.type === "playerCandidates" ? endpoint.subZone : void 0;
	}
	function getMoveMarkSpellID(endpoint) {
		return (endpoint.type === "player" || endpoint.type === "playerCandidates") && endpoint.subZone === "mark" ? endpoint.markSpellID : null;
	}
	function getMovePosition(endpoint) {
		return endpoint.type === "public" || endpoint.type === "unresolved" ? endpoint.position : POSITION_TOP;
	}
	function getPopupSpaceID(endpoint) {
		return endpoint.type === "popup" ? endpoint.spaceID : void 0;
	}
	function getMoveTargetSeats(endpoint) {
		if (endpoint.type === "player") return [endpoint.seatID];
		if (endpoint.type === "playerCandidates") return [...endpoint.seatIDs];
		return [];
	}
	function getMoveCallbackSpellID(route, triggerSpellID) {
		if (route.to.type === "player" || route.to.type === "playerCandidates") return route.to.subZone === "mark" ? route.to.markSpellID : triggerSpellID;
		if (route.from.type === "player" && route.from.subZone === "mark") return route.from.markSpellID;
		return triggerSpellID;
	}
	function playerMoveTarget(seats, area) {
		const unique = [...new Set(seats)];
		const playerArea = area.subZone === "mark" ? {
			subZone: "mark",
			markSpellID: area.markSpellID
		} : { subZone: area.subZone };
		if (unique.length === 1) return {
			type: "player",
			seatID: unique[0],
			...playerArea
		};
		return {
			type: "playerCandidates",
			seatIDs: unique,
			...playerArea
		};
	}
	function summarizeMoveEvent(event, options = {}) {
		const eventOptions = event.options;
		const moveType = event.moveType ?? eventOptions.moveType;
		const label = eventOptions.sourceEvent?.label;
		return {
			type: event.type,
			triggerSpellID: event.protocol.SpellID,
			cardIDs: options.normalizeCardIDs ? [...event.cardIDs] : event.cardIDs,
			...moveType !== void 0 ? { moveType } : {},
			...label ? { label } : {},
			from: event.from,
			to: event.to,
			...options.includeEventCardCount ? { cardCount: event.cardCount } : {},
			options: {
				combinationID: eventOptions.combinationID,
				cardCount: eventOptions.cardCount,
				moveType: eventOptions.moveType,
				...options.includeSourceCards ? { sourceCards: eventOptions.sourceCards?.map((card) => card.id) } : {}
			}
		};
	}
	function summarizeMoveContext(context, options = {}) {
		return {
			from: context.from,
			to: context.to,
			triggerSpellID: context.triggerSpellID,
			cardIDs: context.cardIDs,
			combinationID: context.combinationID,
			cardCount: context.cardCount,
			handMoveCount: context.handMoveCount,
			sourceHandSeat: context.sourceHandSeat,
			targetHandSeat: context.targetHandSeat,
			knownIDs: context.knownIDs,
			...options.includeKnownCardIDs ? { knownCardIDs: context.knownCards?.map((card) => card.id) } : {},
			unknownCount: context.unknownCount,
			...options.includeSourceCardIDs ? { sourceCardIDs: context.sourceCards?.map((card) => card.id) } : {}
		};
	}
	var PROTOCOL_ZONE = Object.freeze({
		OUTSIDE: 0,
		PILE: 1,
		DISCARD: 2,
		PROCESS: 3,
		MARK: 4,
		HAND: 5,
		EQUIP: 6,
		JUDGE: 7,
		POPUP: 8,
		SHUFFLE_PILE: 9,
		EXCHANGE: 10,
		DISCARD_TEMP: 11,
		EXILE: 12
	});
	var PROTOCOL_PUBLIC_ZONE_MAP = new Map([
		[PROTOCOL_ZONE.OUTSIDE, "outside"],
		[PROTOCOL_ZONE.PILE, "pile"],
		[PROTOCOL_ZONE.DISCARD, "discard"],
		[PROTOCOL_ZONE.PROCESS, "process"],
		[PROTOCOL_ZONE.POPUP, "popup"],
		[PROTOCOL_ZONE.SHUFFLE_PILE, "pile"],
		[PROTOCOL_ZONE.EXCHANGE, "exchange"],
		[PROTOCOL_ZONE.DISCARD_TEMP, "process"],
		[PROTOCOL_ZONE.EXILE, "exile"]
	]);
	var PROTOCOL_PLAYER_SUB_ZONE_MAP = new Map([
		[PROTOCOL_ZONE.MARK, "mark"],
		[PROTOCOL_ZONE.HAND, "hand"],
		[PROTOCOL_ZONE.EQUIP, "equip"],
		[PROTOCOL_ZONE.JUDGE, "judge"]
	]);
	function getProtocolPublicZone(zone, fallback = null) {
		return PROTOCOL_PUBLIC_ZONE_MAP.get(zone) ?? fallback;
	}
	function getProtocolPlayerSubZone(zone, fallback = "hand") {
		return zone == null ? fallback : PROTOCOL_PLAYER_SUB_ZONE_MAP.get(zone) ?? fallback;
	}
	function getProtocolMarkSpellID(zone, params = {}, fallback = null) {
		const paramID = params.param || params.toZoneParam || params.fromZoneParam || null;
		const spellID = params.spellID || null;
		if (zone === PROTOCOL_ZONE.MARK) return paramID ?? spellID ?? fallback;
		return params.spellID ?? fallback;
	}
	function isProtocolPlayerZone(zone) {
		return zone != null && PROTOCOL_PLAYER_SUB_ZONE_MAP.has(zone);
	}
	function isKnownProtocolZone(zone) {
		return zone != null && (PROTOCOL_PUBLIC_ZONE_MAP.has(zone) || PROTOCOL_PLAYER_SUB_ZONE_MAP.has(zone));
	}
	var MOVE_TYPE = {
		PRE_OPERATION: 0,
		DRAW: 1,
		USE: 2,
		PLAY: 3,
		DISCARD: 4,
		SELECT_GAIN: 5,
		JUDGE_GAIN: 6,
		POPUP_RETURN: 7,
		MARK_GAIN: 8,
		PUT_IN: 9,
		LIGHTNING_TRANSFER: 10,
		EXCHANGE: 11,
		RECAST: 12,
		PINDIAN: 13,
		AFTER_JUDGE: 14,
		MOVE: 15,
		AFTER_USE: 16,
		AFTER_PLAY: 17,
		GAIN: 18,
		GENERAL_MOVE: 19,
		CRAFT: 20,
		SHOW: 21,
		REPLACE_EQUIP: 22,
		GIVE: 27,
		SYSTEM: 255
	};
	MOVE_TYPE.PRE_OPERATION, MOVE_TYPE.DRAW, MOVE_TYPE.USE, MOVE_TYPE.PLAY, MOVE_TYPE.DISCARD, MOVE_TYPE.SELECT_GAIN, MOVE_TYPE.JUDGE_GAIN, MOVE_TYPE.POPUP_RETURN, MOVE_TYPE.MARK_GAIN, MOVE_TYPE.PUT_IN, MOVE_TYPE.LIGHTNING_TRANSFER, MOVE_TYPE.EXCHANGE, MOVE_TYPE.RECAST, MOVE_TYPE.PINDIAN, MOVE_TYPE.AFTER_JUDGE, MOVE_TYPE.MOVE, MOVE_TYPE.AFTER_USE, MOVE_TYPE.AFTER_PLAY, MOVE_TYPE.GAIN, MOVE_TYPE.GENERAL_MOVE, MOVE_TYPE.CRAFT, MOVE_TYPE.SHOW, MOVE_TYPE.REPLACE_EQUIP, MOVE_TYPE.GIVE, MOVE_TYPE.SYSTEM;
	var ZONE_FIELD = ["FromZone", "ToZone"];
	function validateMoveEvent(event, cardIDs = event.CardIDs) {
		const warnings = [];
		ZONE_FIELD.forEach((field) => {
			if (!isKnownProtocolZone(event[field])) warnings.push({
				code: "UNKNOWN_PROTOCOL_ZONE",
				field,
				value: event[field]
			});
		});
		if (cardIDs.length > 0 && event.CardCount !== cardIDs.length) warnings.push({
			code: "CARD_COUNT_MISMATCH",
			field: "CardIDs",
			expected: event.CardCount,
			actual: cardIDs.length
		});
		return warnings;
	}
	function logMoveEventValidationWarnings(warnings, event) {
		warnings.forEach((warning) => {
			if (trackerLogger.enabled !== false) trackerLogger.warn("移动协议字段异常，已按降级路径继续", {
				warning,
				raw: event
			});
		});
	}
	function isSameZoneShowEvent(event) {
		const { FromZone: fromZone, ToZone: toZone } = event;
		return event.FromID === event.ToID && fromZone === toZone && (toZone !== 1 || event.FromPosition === event.ToPosition) && (toZone !== 4 || event.FromZoneParam === event.ToZoneParam);
	}
	function isPileSingleCardShow(event) {
		return event.MoveType === MOVE_TYPE.SHOW && event.CardCount === 1 && event.FromID === 255 && event.FromZone === 1 && event.ToID === 255 && event.ToZone === 1;
	}
	function inferEventType(event, cardIDs, sameZoneShowRule) {
		const { FromZone: fromZone, ToZone: toZone, MoveType: moveType } = event;
		const known = cardIDs.some((id) => id > 0);
		if (fromZone === 2 && toZone === 9) return "shuffleDiscardIntoPile";
		if (sameZoneShowRule?.(event) === "plugin") return "noop";
		if (isSameZoneShowEvent(event)) {
			if (sameZoneShowRule?.(event) === "ignore" || !known) return "noop";
			return "showCards";
		}
		if (fromZone === 1 && toZone === 5) return known ? "drawKnown" : "drawUnknown";
		if (toZone === 2 && known) return "discardKnown";
		if (toZone === 1 && [
			2,
			5,
			10,
			11
		].includes(fromZone)) return "returnToPile";
		if (toZone === 4) return "moveToMark";
		if (toZone === 8) return known ? "moveKnown" : "moveUnknown";
		if (toZone === 6) return "moveToEquip";
		if (toZone === 7) return "moveToJudge";
		if (moveType === MOVE_TYPE.JUDGE_GAIN && known) return "showCards";
		return known ? "moveKnown" : "moveUnknown";
	}
	function getProtocolMoveSpecialLabel(event) {
		if (event.MoveType !== MOVE_TYPE.GAIN) return void 0;
		const fromZone = getProtocolPublicZone(event.FromZone);
		if (fromZone === "pile") return "从牌堆获取牌";
		if (fromZone === "discard") return "从弃牌堆获取牌";
	}
	function normalizeMoveEndpoints(move) {
		const playerEndpoint = (zone, seatID, param) => {
			const subZone = getProtocolPlayerSubZone(zone);
			if (subZone === "mark") return {
				type: "player",
				seatID,
				subZone,
				markSpellID: getProtocolMarkSpellID(zone, {
					param,
					spellID: move.SpellID
				}, move.SpellID)
			};
			return {
				type: "player",
				seatID,
				subZone
			};
		};
		const publicEndpoint = (zone, position) => {
			if (zone === 0) return { type: "outside" };
			const name = getProtocolPublicZone(zone);
			if (name === "pile" || name === "discard" || name === "process" || name === "exchange" || name === "exile") return {
				type: "public",
				zone: name,
				position
			};
			return null;
		};
		return {
			from: isProtocolPlayerZone(move.FromZone) ? playerEndpoint(move.FromZone, move.FromID, move.FromZoneParam) : move.FromZone === 8 ? {
				type: "popup",
				spaceID: move.FromID === 255 ? move.SpellID : move.FromID
			} : publicEndpoint(move.FromZone, move.FromPosition) ?? {
				type: "unresolved",
				position: move.FromPosition
			},
			to: isProtocolPlayerZone(move.ToZone) ? playerEndpoint(move.ToZone, move.ToID, move.ToZoneParam) : move.ToZone === 8 ? {
				type: "popup",
				spaceID: move.SpellID
			} : publicEndpoint(move.ToZone, move.ToPosition) ?? {
				type: "public",
				zone: "process",
				position: move.ToPosition
			}
		};
	}
	function normalizeMoveEvent(patched, raw = patched, sameZoneShowRule) {
		const cardIDs = patched.CardIDs;
		if (trackerLogger.enabled) logMoveEventValidationWarnings(validateMoveEvent(patched, cardIDs), raw);
		const cardCount = patched.CardCount;
		const type = inferEventType(patched, cardIDs, sameZoneShowRule);
		return {
			type,
			cardIDs,
			cardCount,
			protocol: patched,
			moveType: patched.MoveType,
			...normalizeMoveEndpoints(patched),
			options: {
				cardCount,
				moveType: patched.MoveType,
				sourceEvent: {
					type,
					spellID: patched.SpellID,
					label: getProtocolMoveSpecialLabel(patched) ?? patched.Label,
					moveType: patched.MoveType,
					raw
				}
			},
			raw
		};
	}
	function isSpecialZoneMove(move) {
		if (move.ToZone === 12 || move.FromZone === 12) return true;
		if (move.FromZone === 0 && move.ToZone === 1 && move.ToPosition === 65280 && move.MoveType === 19) return true;
		return move.FromZone === 2 && move.ToZone === 9 && move.MoveType === 255;
	}
	function applyOpeningMoveFlow(patched, game) {
		if (patched.ToZone === 12 || patched.FromZone === 12) return { isSpecialZone: true };
		if (patched.FromZone === 0 && patched.ToZone === 1 && patched.ToPosition === 65280 && patched.MoveType === 19) {
			if (!game.isGameStart) game.isGameStart = null;
			return { isSpecialZone: true };
		}
		if (patched.FromZone === 2 && patched.ToZone === 9 && patched.MoveType === 255) {
			game.isPassed = false;
			return { isSpecialZone: true };
		}
		if (patched.FromZone === 1 && patched.MoveType === 19 && patched.SpellID === 0 && !game.isGameStart && !game.isPassed) {
			if (game.isPassed === false) game.isPassed = null;
			if (game.isGameStart !== null) patched.FromPosition = POSITION_RANDOM;
		}
		if (patched.FromZone === 1 && patched.ToZone === 5 && patched.MoveType === 1) {
			const isFaceUpDraw = patched.CardCount > 0 && patched.CardIDs.filter((id) => id > 0).length === patched.CardCount;
			let inferredRecordSeatID;
			if (game.isRecord && game.myID === void 0 && isFaceUpDraw) inferredRecordSeatID = patched.ToID;
			if (!game.isGameStart && !game.isPassed) {
				if (game.isGameStart === null) game.isGameStart = false;
				if (isFaceUpDraw) patched.FromPosition = POSITION_RANDOM;
			}
			return {
				isSpecialZone: false,
				inferredRecordSeatID
			};
		}
		return { isSpecialZone: false };
	}
	var GUI_FU_ROLE_DATA_ID = 3709;
	var FULL_HAND_ROLE_OPT_SPELL_IDS = new Set([
		4,
		5,
		357,
		372,
		501,
		811,
		921,
		3119,
		3437,
		3876,
		4025
	]);
	var PARTIAL_HAND_ROLE_OPT_SPELL_IDS = new Set([
		774,
		851,
		3310
	]);
	function shouldIgnoreTrackerMove({ CardCount, MoveType, ToZone, isSend }) {
		return CardCount === 0 || MoveType === 0 || ToZone === 11 || !!isSend;
	}
	function hasMixedTrackerMoveVisibility({ CardIDs, CardCount }) {
		const knownCount = CardIDs.filter((cardID) => cardID > 0).length;
		return knownCount !== CardCount && knownCount !== 0;
	}
	function normalizeTrackerMovePosition(input, positionRule) {
		const { CardIDs, CardCount, FromZone, FromPosition, ToID, ToZone, ToPosition, MoveType, SpellID } = input;
		const positions = positionRule?.(input);
		let fromPosition = positions?.FromPosition ?? FromPosition;
		let toPosition = positions?.ToPosition ?? ToPosition;
		if (FromZone === 1 && FromPosition === 65282 && MoveType === 13 && CardCount === 1) fromPosition = POSITION_TOP;
		if (FromZone === 1 && FromPosition === 65281 && ToZone === 5 && SpellID === 0 && MoveType === 1 && CardCount === 4 && CardIDs.length === CardCount && CardIDs.every((id) => CardConfig.GetInstance().getCard(id)?.type == 8)) fromPosition = POSITION_RANDOM;
		if (ToZone === 1 && ToID === 255 && ToPosition === 65280 && CardIDs.some((cardID) => cardID === 4400 || cardID === 4401)) toPosition = POSITION_RANDOM;
		if (FromZone === 5 && ToZone === 1 && SpellID === 0 && MoveType === 19) toPosition = POSITION_RANDOM;
		return {
			FromPosition: fromPosition,
			ToPosition: toPosition
		};
	}
	function shouldRevealAsFullHand({ handCount, observedHandCount, localHandCount }) {
		const count = Number(handCount) || 0;
		if (count <= 0) return false;
		if (observedHandCount !== void 0 && observedHandCount !== null) return count === Number(observedHandCount);
		const fallbackCount = Number(localHandCount) || 0;
		return fallbackCount > 0 && count === fallbackCount;
	}
	function getPositiveIDs(cardIDs = []) {
		return Array.from(new Set(cardIDs.filter((id) => id > 0)));
	}
	var BaseCard = class {
		constructor(id) {
			this.setCardInfo(id);
		}
		setCardInfo(id) {
			this.id = id;
			const cardInfo = CardConfig.GetInstance().getCard(id);
			this.name = cardInfo?.name ?? "";
			this.color = cardInfo?.color ?? 0;
			this.number = cardInfo?.number ?? 0;
			this.type = cardInfo?.type ?? 0;
			this.spellId = cardInfo?.spellId ?? 0;
			this.ncn = cardInfo?.ncn ?? this.name;
			return this;
		}
	};
	var CARD_INSTANCE_STATUS = {
		UNKNOWN: 0,
		APPEARED: 1,
		DISCARD: 2,
		REMOVED: 3
	};
	var CARD_INSTANCE_STATUSES = [
		CARD_INSTANCE_STATUS.UNKNOWN,
		CARD_INSTANCE_STATUS.APPEARED,
		CARD_INSTANCE_STATUS.DISCARD,
		CARD_INSTANCE_STATUS.REMOVED
	];
	var CardInstance = class extends BaseCard {
		constructor(id) {
			super(id);
			this.status = CARD_INSTANCE_STATUS.UNKNOWN;
		}
	};
	var CardCounter = class {
		statusIndexCache;
		cardsByStatusCache;
		cardInstancesCache;
		registeredCards;
		cursor = null;
		revision = 0;
		cardStatuses = new WeakMap();
		roomCardCursor;
		constructor(room) {
			this.room = room;
			this.nameIndex = {};
			this.colorIndex = Array.from({ length: 7 }, () => new Set());
			this.numberIndex = Array.from({ length: 14 }, () => new Set());
			this.typeIndex = Array.from({ length: 4 }, () => new Set());
			this.statusIndexCache = this.createStatusIndex();
			this.cardsByStatusCache = this.createCardsByStatus();
			this.currentQuery = null;
			this.cardInstancesCache = [];
			this.registeredCards = new Set();
			this.roomCardCursor = 0;
			this.initInstances();
			this.roomCardCursor = this.room.cards.length;
			this.cursor = room.dirtyCardLog.cursor;
		}
		get statusIndex() {
			this.update();
			return this.statusIndexCache;
		}
		get cardsByStatus() {
			this.update();
			return this.cardsByStatusCache;
		}
		get cardInstances() {
			this.update();
			return this.cardInstancesCache;
		}
		get querySet() {
			const query = this.currentQuery;
			if (!query) return new Set();
			this.update();
			const matchingIDs = this[query.dimension][query.key];
			if (!matchingIDs) return new Set();
			if (query.status === void 0) return new Set(matchingIDs);
			const statusIDs = this.statusIndexCache[query.status];
			return new Set(Array.from(matchingIDs).filter((id) => statusIDs.has(id)));
		}
		initInstances() {
			this.room.unlocatedIdentities.forEach((cardID) => {
				this.registerIdentity(cardID);
			});
			this.room.trackedCards.forEach((card) => {
				this.addCard(card);
			});
		}
		addCard(card) {
			if (!card) return;
			this.registerCard(card);
			if (card.id > 0) this.registerIdentity(card.id);
			this.syncCardStatus(card);
			this.advanceRoomCardCursor();
		}
		removeCard(card) {
			this.removeCardStatus(card);
			this.registeredCards.delete(card);
			this.cardStatuses.delete(card);
			this.revision += 1;
			if (this.room.unlocatedIdentities.has(card.id)) {
				this.registerIdentity(card.id).status = CARD_INSTANCE_STATUS.UNKNOWN;
				this.statusIndexCache[CARD_INSTANCE_STATUS.UNKNOWN].add(card.id);
			}
		}
		update() {
			if (this.room.dirtyCardLog.isCurrent(this.cursor) && this.roomCardCursor === this.room.cards.length) return;
			const changes = this.room.dirtyCardLog.consume(this.cursor);
			const newRoomCards = this.collectNewRoomCards();
			const affectedCards = changes.overflowed ? new Set(this.room.trackedCards) : changes.statusCards;
			newRoomCards.forEach((card) => affectedCards.add(card));
			for (const event of changes.events) {
				const previousCardID = event.detail.previousCardID;
				if (typeof previousCardID === "number" && this.room.unlocatedIdentities.has(previousCardID)) this.restoreUnknownIdentity(previousCardID);
			}
			if (changes.overflowed) this.room.unlocatedIdentities.forEach((cardID) => this.restoreUnknownIdentity(cardID));
			if (!changes.overflowed) affectedCards.forEach((card) => {
				const previous = this.cardStatuses.get(card);
				if (previous?.id === card.id && previous.status === this.getCardStatus(card)) affectedCards.delete(card);
			});
			affectedCards.forEach((card) => {
				if (!this.registeredCards.has(card) && !this.room.hasCardEntity(card)) return;
				if (card.id > 0 && this.room.cardIndex.get(card.id) !== card && this.room.unlocatedIdentities.has(card.id)) return;
				this.addCard(card);
			});
			this.cursor = changes.cursor;
		}
		restoreUnknownIdentity(cardID) {
			if (this.cardInstancesCache[cardID]?.status === CARD_INSTANCE_STATUS.UNKNOWN) return;
			this.revision += 1;
			this.statusIndexCache.forEach((set) => set.delete(cardID));
			this.registerIdentity(cardID).status = CARD_INSTANCE_STATUS.UNKNOWN;
			this.statusIndexCache[CARD_INSTANCE_STATUS.UNKNOWN].add(cardID);
		}
		registerCard(card) {
			if (this.registeredCards.has(card)) return false;
			this.registeredCards.add(card);
			return true;
		}
		registerIdentity(cardID) {
			const existing = this.cardInstancesCache[cardID];
			if (existing) return existing;
			this.revision += 1;
			const instance = new CardInstance(cardID);
			this.cardInstancesCache[cardID] = instance;
			if (!(instance.name in this.nameIndex)) this.nameIndex[instance.name] = new Set();
			this.nameIndex[instance.name].add(cardID);
			this.colorIndex[instance.color].add(cardID);
			this.numberIndex[instance.number].add(cardID);
			this.typeIndex[instance.type].add(cardID);
			if (instance.color === 3 && instance.number >= 2 && instance.number <= 9) this.numberIndex[0].add(cardID);
			if (instance.spellId === 1) this.colorIndex[Math.ceil(instance.color / 2) + 4].add(cardID);
			this.statusIndexCache[CARD_INSTANCE_STATUS.UNKNOWN].add(cardID);
			return instance;
		}
		collectNewRoomCards() {
			if (this.roomCardCursor > this.room.cards.length) this.roomCardCursor = 0;
			const appendedCards = this.room.cards.slice(this.roomCardCursor);
			if (appendedCards.length > 0) {}
			const newCards = appendedCards.filter((card) => !this.registeredCards.has(card));
			this.roomCardCursor = this.room.cards.length;
			return newCards;
		}
		advanceRoomCardCursor() {
			if (this.roomCardCursor > this.room.cards.length) this.roomCardCursor = 0;
			while (this.roomCardCursor < this.room.cards.length && this.registeredCards.has(this.room.cards[this.roomCardCursor])) this.roomCardCursor += 1;
		}
		createStatusIndex() {
			return Array.from(CARD_INSTANCE_STATUSES, () => new Set());
		}
		createCardsByStatus() {
			return Array.from(CARD_INSTANCE_STATUSES, () => new Set());
		}
		getCardStatus(card) {
			if (card.location === "pile" || card.location === "player" && card.subZone === "hand" && card.isKnown !== true) return CARD_INSTANCE_STATUS.UNKNOWN;
			if (card.location === "player" || card.location === "process" || card.location === "exchange" || card.location === "popup" || card.location === "suspended") return CARD_INSTANCE_STATUS.APPEARED;
			if (card.location === "discard") return CARD_INSTANCE_STATUS.DISCARD;
			return CARD_INSTANCE_STATUS.REMOVED;
		}
		syncCardStatus(card) {
			const previous = this.cardStatuses.get(card);
			const status = this.getCardStatus(card);
			if (previous?.id === card.id && previous.status === status) return;
			this.revision += 1;
			this.removeCardStatus(card);
			this.addCardStatus(card);
			this.cardStatuses.set(card, {
				id: card.id,
				status
			});
		}
		addCardStatus(card) {
			const status = this.getCardStatus(card);
			const instance = card.id > 0 ? this.cardInstancesCache[card.id] ?? null : null;
			this.cardsByStatusCache[status].add(card);
			if (!instance) return;
			instance.status = status;
			if (card.id > 0) this.statusIndexCache[status].add(card.id);
		}
		removeCardStatus(card) {
			this.cardsByStatusCache.forEach((set) => set.delete(card));
			if (card.id > 0) this.statusIndexCache.forEach((set) => set.delete(card.id));
		}
		query(dimension, key, status) {
			this.currentQuery = {
				dimension,
				key,
				status
			};
		}
	};
	function getCount(event) {
		return event.cardCount;
	}
	function hasPositiveID(cardIDs = []) {
		return cardIDs.some((id) => id > 0);
	}
	function nextGroupID(room, spellID, label) {
		return `${label}_${spellID}_${++room.constraintGroupSeq}`;
	}
	function patchEvent(event, patch = {}) {
		return {
			...event,
			type: patch.type ?? event.type,
			cardIDs: patch.cardIDs ?? event.cardIDs,
			cardCount: patch.cardCount ?? event.cardCount,
			from: patch.from ?? event.from,
			to: patch.to ?? event.to,
			options: {
				...event.options,
				...patch.options ?? {}
			}
		};
	}
	function getSourceZoneCards(event, room) {
		if (event.from.type !== "public") return [];
		return [...room.zones.get(event.from.zone)?.cards ?? []];
	}
	function getEventSourceCards(event, room) {
		const count = getCount(event);
		const knownCards = room.findCardsByIDs(event.cardIDs);
		if (knownCards.length > 0) return knownCards.slice(0, count);
		if (event.from.type === "player") return getUnknownPlayerCards(room, event.from.seatID, count, event.from.subZone);
		return getTopFirstCards(getSourceZoneCards(event, room)).slice(0, count);
	}
	function getUnknownPlayerCards(room, seatID, count, subZone = "hand") {
		if (seatID === void 0) return [];
		const playerCards = [];
		if (!(count > 0)) return playerCards;
		const unknownCards = room.counter?.cardsByStatus?.[CARD_INSTANCE_STATUS.UNKNOWN] ?? room.cards;
		for (const card of unknownCards) if (card.location === "player" && card.subZone === subZone && card.seats.has(seatID) && card.isKnown !== true) {
			playerCards.push(card);
			if (playerCards.length >= count) break;
		}
		return playerCards;
	}
	function getTopFirstCards(cards = []) {
		return cards.slice().reverse();
	}
	function defineSkillState(key, dispose) {
		return {
			read(room) {
				return room.readSkillState(key);
			},
			ensure(room, create) {
				return room.ensureSkillState(key, create);
			},
			set(room, state) {
				room.setSkillState(key, state);
			},
			clear(room) {
				const state = room.readSkillState(key);
				if (state !== void 0) dispose?.(room, state);
				room.deleteSkillState(key);
			}
		};
	}
	function deleteSpellState(room, key, spellID) {
		const state = room.readSkillState(key);
		if (!state) return;
		delete state.bySpell[String(spellID)];
		if (Object.keys(state.bySpell).length === 0) room.deleteSkillState(key);
	}
	var chengLieDiscardQueue = defineSkillState("chengLieDiscardQueue");
	function decorateChengLieMove(event, room) {
		const move = event.protocol;
		if (event.type === "noop" || move.SpellID !== 3208) return event;
		const fromZone = move.FromZone;
		const toZone = move.ToZone;
		const fromZoneParam = move.FromZoneParam;
		const moveType = move.MoveType;
		const pendingIDs = chengLieDiscardQueue.read(room);
		if (hasPositiveID(event.cardIDs)) {
			if (pendingIDs) {
				const ids = new Set(getPositiveIDs(event.cardIDs));
				chengLieDiscardQueue.set(room, pendingIDs.filter((id) => !ids.has(id)));
			}
			return event;
		}
		if (fromZone === 4 && fromZoneParam === 3208 && toZone === 2 && moveType === 15 && pendingIDs) {
			const availableIDs = pendingIDs.filter((id) => room.cardIndex.get(id)?.location === "outside");
			const cardIDs = availableIDs.slice(0, getCount(event));
			const remainingIDs = availableIDs.slice(cardIDs.length);
			if (remainingIDs.length > 0) chengLieDiscardQueue.set(room, remainingIDs);
			else chengLieDiscardQueue.clear(room);
			return patchEvent(event, {
				cardIDs,
				options: { pileIdentityCardIDs: cardIDs }
			});
		}
		if (fromZone === 10) {
			if (toZone === 10) return event;
			const exchange = room.getZone("exchange");
			const knownCards = exchange.cards.filter((card) => card.id > 0);
			const placeholders = room.createExternalCards([], knownCards.length);
			knownCards.forEach((card, index) => {
				const placeholder = placeholders[index];
				placeholder.moveToPublicZone("exchange");
				exchange.replaceCard(card, placeholder);
				if (pendingIDs?.includes(card.id)) {
					room.removeCardsFromConstraintGroups([card]);
					card.moveToPublicZone("outside");
				} else room.identity.suspendKnownCard(card, "chengLie:hiddenExchange");
			});
			return event;
		}
		if (moveType !== MOVE_TYPE.EXCHANGE || fromZone !== 1 || toZone !== 10) return event;
		const cards = room.getPublicEndpointCards("pile", getCount(event), POSITION_TOP);
		const knownCards = new Set(cards.filter((card) => card.id > 0 && card.isKnown === true));
		const cardIDs = Array.from(knownCards, (card) => card.id);
		chengLieDiscardQueue.set(room, [...new Set([...pendingIDs ?? [], ...cardIDs])]);
		return patchEvent(event, {
			cardIDs,
			from: event.from.type === "public" ? {
				...event.from,
				position: POSITION_TOP
			} : event.from,
			options: {
				sourceCards: cards.filter((card) => !knownCards.has(card)),
				pileIdentityCardIDs: cardIDs
			}
		});
	}
	var chengLiePlugin = {
		id: "chengLie",
		spellIDs: [3208],
		excludesGenericHandExchange: true,
		positionRule: (event) => event.FromZone === 1 && event.FromPosition === 65282 ? { FromPosition: POSITION_TOP } : void 0,
		decorateMove: decorateChengLieMove
	};
	var DUO_QI_GAIN_ALL_SPELL_ID = 3730;
	var DUO_QI_RANDOM_GAIN_SPELL_ID = 3731;
	var DUO_QI_STATE_KEY = "duoQi";
	var duoQiState = defineSkillState(DUO_QI_STATE_KEY);
	function getDuoQiState(room) {
		const state = duoQiState.read(room);
		return state?.active === true ? state : void 0;
	}
	function getHandCards$1(room, seatID) {
		return room.cards.filter((card) => card.location === "player" && card.subZone === "hand" && card.seats.has(seatID));
	}
	function getKnownInitialCardsForSeat(state, seatID) {
		let cardIDs = state.initialCardIDsBySeat.get(seatID);
		if (!cardIDs) {
			cardIDs = new Set();
			state.initialCardIDsBySeat.set(seatID, cardIDs);
		}
		return cardIDs;
	}
	function bindInitialCardID(state, cardID, seatID) {
		if (!state.allCardIDs.has(cardID)) return false;
		if (state.initialSeatByCardID.get(cardID) !== void 0) return false;
		state.initialSeatByCardID.set(cardID, seatID);
		getKnownInitialCardsForSeat(state, seatID).add(cardID);
		state.unresolvedCardIDs.delete(cardID);
		return true;
	}
	function convergeInitialSeats(state) {
		let changed = true;
		while (changed && state.unresolvedCardIDs.size > 0) {
			changed = false;
			const seatsWithCapacity = Array.from(state.initialHandCountsBySeat, ([seatID, count]) => {
				const knownCount = state.initialCardIDsBySeat.get(seatID)?.size ?? 0;
				return {
					seatID,
					remaining: Math.max(0, count - knownCount)
				};
			}).filter(({ remaining }) => remaining > 0);
			if (seatsWithCapacity.length !== 1) return;
			const [{ seatID, remaining }] = seatsWithCapacity;
			if (remaining !== state.unresolvedCardIDs.size) return;
			Array.from(state.unresolvedCardIDs).forEach((cardID) => {
				changed = bindInitialCardID(state, cardID, seatID) || changed;
			});
		}
	}
	function initializeDuoQiState(game, cardIDs) {
		const room = game.room;
		const normalizedCardIDs = getPositiveIDs(cardIDs);
		if (!room || normalizedCardIDs.length === 0) return void 0;
		const state = {
			active: true,
			initialized: true,
			allCardIDs: new Set(normalizedCardIDs),
			initialHandCountsBySeat: new Map(),
			initialCardIDsBySeat: new Map(),
			initialSeatByCardID: new Map(),
			initialSeatByEntity: new Map(),
			unresolvedCardIDs: new Set(normalizedCardIDs),
			activations: new Map(),
			pendingRandomHandGroups: [],
			sequence: 0
		};
		room.seatIDs.forEach((seatID) => {
			const handCards = getHandCards$1(room, seatID);
			state.initialHandCountsBySeat.set(seatID, handCards.length);
			state.initialCardIDsBySeat.set(seatID, new Set());
			handCards.forEach((card) => {
				state.initialSeatByEntity.set(card, seatID);
				if (card.id > 0 && card.isKnown === true && state.allCardIDs.has(card.id)) bindInitialCardID(state, card.id, seatID);
			});
		});
		convergeInitialSeats(state);
		duoQiState.set(room, state);
		return state;
	}
	function recordDuoQiActivation(game, msg) {
		if (msg.SpellID !== 3731) return void 0;
		const room = game.room;
		if (!room) return void 0;
		const state = getDuoQiState(room);
		if (!state) return void 0;
		const effectIndex = Number(msg.EffectIndex);
		if (effectIndex !== 2) return void 0;
		const ownerSeatID = msg.SkillOwerSeatID ?? msg.SeatID ?? msg.SrcSeatID;
		const targetSeatID = msg.DestSeatIDs?.[0];
		if (ownerSeatID === void 0 || targetSeatID === void 0 || ownerSeatID === targetSeatID) return;
		const activation = {
			ownerSeatID,
			targetSeatID,
			effectIndex,
			sequence: ++state.sequence,
			skipInference: ownerSeatID === room.mySeatID
		};
		state.activations.set(msg.SpellID, activation);
		return activation;
	}
	function recordDuoQiRoleDataTarget(game, msg) {
		const room = game.room;
		if (!room) return void 0;
		if (msg.Datas?.length < 2) return void 0;
		const state = getDuoQiState(room);
		if (!state) return void 0;
		const targetSeatID = msg.SeatID;
		const ownerSeatID = msg.Datas[1];
		if (targetSeatID === ownerSeatID) return;
		const activation = {
			ownerSeatID,
			targetSeatID,
			effectIndex: 1,
			sequence: ++state.sequence,
			skipInference: ownerSeatID === room.mySeatID
		};
		state.activations.set(DUO_QI_GAIN_ALL_SPELL_ID, activation);
		return activation;
	}
	function activationMatchesMove(activation, event) {
		if (getMoveZone(event.to) !== "player" || getMoveSubZone(event.to) !== "hand" || getMoveSeat(event.to) !== activation.ownerSeatID) return false;
		if (getMoveZone(event.from) === "discard") return true;
		return event.from.type === "player" && getMoveSubZone(event.from) === "hand" && getMoveSeat(event.from) === activation.targetSeatID;
	}
	function getInitialCardIDsForSeat(state, seatID) {
		return Array.from(state.initialCardIDsBySeat.get(seatID) ?? []);
	}
	function getInitialEntitiesForSeat(state, seatID) {
		return Array.from(state.initialSeatByEntity).filter(([, initialSeatID]) => initialSeatID === seatID).map(([card]) => card);
	}
	function isCardInOwnerHand(card, ownerSeatID) {
		return card.location === "player" && card.subZone === "hand" && card.seats.size === 1 && card.seats.has(ownerSeatID);
	}
	function decorateGainAll(event, room, state) {
		const activation = state.activations.get(DUO_QI_GAIN_ALL_SPELL_ID);
		if (!activation || activation.skipInference || !activationMatchesMove(activation, event)) return event;
		if (event.cardIDs.some((cardID) => cardID > 0)) return event;
		const sourceZone = getMoveZone(event.from) === "discard" ? 2 : 5;
		resolveRandomHandCandidatesForGainAll(event, room, state, activation, sourceZone);
		const sourceCards = collectGainAllSourceCards(room, state, activation.targetSeatID, activation.ownerSeatID, sourceZone);
		const cardCount = getCount(event);
		if (sourceCards.length !== cardCount) return event;
		return patchEvent(event, { options: {
			sourceCards,
			pileIdentityCardIDs: sourceCards.filter((card) => card.id > 0).map((card) => card.id)
		} });
	}
	function resolveRandomHandCandidatesForGainAll(event, room, state, activation, sourceZone) {
		const cardCount = getCount(event);
		if (cardCount <= 0) return;
		const definiteSourceCards = collectGainAllSourceCards(room, state, activation.targetSeatID, activation.ownerSeatID, sourceZone);
		const groups = state.pendingRandomHandGroups.filter((group) => group.ownerSeatID === activation.ownerSeatID && group.targetSeatID === activation.targetSeatID && group.gainedCount > 0);
		if (groups.length !== 1) return;
		const [group] = groups;
		const candidateCards = Array.from(group.candidateCardIDs).map((cardID) => room.cardIndex.get(cardID)).filter((card) => Boolean(card)).filter((card) => isCardInGainAllSource(card, activation.targetSeatID, sourceZone));
		const alreadyTargetCards = candidateCards.filter((card) => state.initialSeatByEntity.get(card) === activation.targetSeatID);
		const unresolvedCandidateCards = candidateCards.filter((card) => !alreadyTargetCards.includes(card)).filter((card) => !definiteSourceCards.includes(card));
		const missingCount = cardCount - definiteSourceCards.length;
		if (missingCount < 0 || unresolvedCandidateCards.length !== missingCount) return;
		const confirmedCards = [...alreadyTargetCards, ...unresolvedCandidateCards];
		if (confirmedCards.length === 0 || confirmedCards.length > group.gainedCount) return;
		const reassignments = planInitialEntitySeatReassignments(state, group, unresolvedCandidateCards, activation.targetSeatID);
		if (!reassignments) return;
		applyInitialEntitySeatReassignments(state, reassignments, activation.targetSeatID);
		confirmedCards.forEach((card) => {
			bindInitialCardID(state, card.id, activation.targetSeatID);
			group.candidateCardIDs.delete(card.id);
		});
		group.gainedCount -= confirmedCards.length;
		if (group.gainedCount <= 0) state.pendingRandomHandGroups = state.pendingRandomHandGroups.filter((candidate) => candidate !== group);
	}
	function planInitialEntitySeatReassignments(state, group, cards, targetSeatID) {
		const replacements = Array.from(group.candidateEntities).filter((candidate) => candidate.id <= 0 && !cards.includes(candidate) && state.initialSeatByEntity.get(candidate) === targetSeatID);
		const reassignments = [];
		for (const card of cards) {
			const previousSeatID = state.initialSeatByEntity.get(card);
			if (previousSeatID === targetSeatID) continue;
			const replacement = replacements.shift();
			if (!replacement) return null;
			reassignments.push({
				card,
				replacement,
				previousSeatID
			});
		}
		return reassignments;
	}
	function applyInitialEntitySeatReassignments(state, reassignments, targetSeatID) {
		reassignments.forEach(({ card, replacement, previousSeatID }) => {
			if (previousSeatID === void 0) state.initialSeatByEntity.delete(replacement);
			else state.initialSeatByEntity.set(replacement, previousSeatID);
			state.initialSeatByEntity.set(card, targetSeatID);
		});
	}
	function collectGainAllSourceCards(room, state, targetSeatID, ownerSeatID, sourceZone) {
		const targetCards = new Set(getInitialEntitiesForSeat(state, targetSeatID));
		getInitialCardIDsForSeat(state, targetSeatID).map((cardID) => room.cardIndex.get(cardID)).filter((card) => Boolean(card)).forEach((card) => targetCards.add(card));
		return Array.from(targetCards).filter((card) => !isCardInOwnerHand(card, ownerSeatID)).filter((card) => isCardInGainAllSource(card, targetSeatID, sourceZone));
	}
	function isCardInGainAllSource(card, targetSeatID, sourceZone) {
		if (sourceZone === 2) return card.location === "discard";
		return card.location === "player" && card.subZone === "hand" && card.seats.has(targetSeatID);
	}
	function collectRecentDiscardSourceCards(event, room, state, activation) {
		const targetInitialCardIDs = getInitialCardIDsForSeat(state, activation.targetSeatID);
		const targetInitialCardIDsInDiscard = new Set(targetInitialCardIDs.filter((cardID) => room.cardIndex.get(cardID)?.location === "discard"));
		const sourceCandidates = room.getZone("discard").cards.filter((card) => targetInitialCardIDsInDiscard.has(card.id));
		const gainedCount = getCount(event);
		if (gainedCount <= 0 || sourceCandidates.length < gainedCount) return [];
		return sourceCandidates.slice(-gainedCount).reverse();
	}
	function decorateRandomDiscardGain(event, room, state) {
		const activation = state.activations.get(DUO_QI_RANDOM_GAIN_SPELL_ID);
		if (!activation || activation.skipInference || !activationMatchesMove(activation, event)) return event;
		if (getMoveZone(event.from) !== "discard" || event.cardIDs.some((cardID) => cardID > 0)) return event;
		const gainedCount = getCount(event);
		const sourceCards = collectRecentDiscardSourceCards(event, room, state, activation);
		if (gainedCount <= 0 || sourceCards.length !== gainedCount) return event;
		return patchEvent(event, { options: {
			sourceCards,
			pileIdentityCardIDs: sourceCards.filter((card) => card.id > 0).map((card) => card.id)
		} });
	}
	function decorateDuoQiMove(event, room) {
		const state = getDuoQiState(room);
		if (!state) return event;
		const spellID = event.protocol.SpellID;
		if (spellID === 3730) return decorateGainAll(event, room, state);
		if (spellID === 3731) return decorateRandomHandGain(decorateRandomDiscardGain(event, room, state), state);
		return event;
	}
	function decorateRandomHandGain(event, state) {
		const activation = state.activations.get(DUO_QI_RANDOM_GAIN_SPELL_ID);
		if (!activation || activation.skipInference || !activationMatchesMove(activation, event)) return event;
		if (event.from.type !== "player" || getMoveSubZone(event.from) !== "hand" || event.cardIDs.some((cardID) => cardID > 0) || event.options.sourceCards?.length) return event;
		const count = getCount(event);
		const candidateEntities = new Set(getInitialEntitiesForSeat(state, activation.targetSeatID).filter((card) => card.location === "player" && card.subZone === "hand" && card.seats.has(activation.targetSeatID)));
		if (count <= 0 || candidateEntities.size < count) return event;
		const group = {
			ownerSeatID: activation.ownerSeatID,
			targetSeatID: activation.targetSeatID,
			candidateEntities,
			candidateCardIDs: new Set(),
			gainedCount: count,
			sequence: activation.sequence
		};
		state.pendingRandomHandGroups.push(group);
		return patchEvent(event, { options: {
			forceRandomHandTransferCandidates: true,
			pluginMeta: {
				...event.options.pluginMeta,
				duoQi: { sequence: group.sequence }
			}
		} });
	}
	function decorateDuoQiKnownMove(event, room) {
		const state = getDuoQiState(room);
		if (!state || state.pendingRandomHandGroups.length === 0) return event;
		const fromSeatID = getMoveSeat(event.from);
		if (getMoveSubZone(event.from) !== "hand" || !Number.isFinite(fromSeatID) || !event.cardIDs.some((cardID) => cardID > 0)) return event;
		const group = state.pendingRandomHandGroups.slice().reverse().find((candidate) => candidate.ownerSeatID === fromSeatID && candidate.gainedCount > 0);
		if (!group) return event;
		const candidateIDs = event.cardIDs.filter((cardID) => cardID > 0).filter((cardID) => state.allCardIDs.has(cardID) && !state.initialSeatByCardID.has(cardID));
		if (candidateIDs.length === 0) return event;
		return patchEvent(event, { options: { pluginMeta: {
			...event.options.pluginMeta,
			duoQi: {
				candidateIDs,
				sequence: group.sequence
			}
		} } });
	}
	function decorateDuoQiEntitySafety(event, room) {
		const state = getDuoQiState(room);
		if (!state) return event;
		const move = event.protocol;
		const spellID = move.SpellID;
		const fromSeatID = move.FromID;
		if (!(move.FromZone === 5 && !event.cardIDs.some((cardID) => cardID > 0)) || spellID === 3730) return event;
		if (spellID === 3731) return event;
		const selectionCount = getCount(event);
		const sourcePlayer = room.getPlayer(fromSeatID);
		const physicalHandCards = getHandCards$1(room, fromSeatID);
		const sourceHandCount = sourcePlayer?.hasObservedHandCount ? sourcePlayer.observedHandCount : physicalHandCards.length;
		if (sourceHandCount <= 0 || selectionCount >= sourceHandCount) return event;
		physicalHandCards.forEach((card) => {
			if (card.id > 0 && state.initialSeatByCardID.has(card.id)) return;
			state.initialSeatByEntity.delete(card);
		});
		return event;
	}
	function findInitialSeatByCard(state, room, cardID) {
		const existingSeatID = state.initialSeatByCardID.get(cardID);
		if (existingSeatID !== void 0) return existingSeatID;
		const card = room.cardIndex.get(cardID);
		if (!card) return void 0;
		if (state.pendingRandomHandGroups.some((group) => group.candidateCardIDs.has(cardID))) return;
		const entitySeatID = state.initialSeatByEntity.get(card);
		if (entitySeatID !== void 0) return entitySeatID;
	}
	function observeDuoQiKnownCardIDs(room, cardIDs) {
		const state = getDuoQiState(room);
		if (!state) return;
		getPositiveIDs(cardIDs).forEach((cardID) => {
			if (!state.allCardIDs.has(cardID)) return;
			const initialSeatID = findInitialSeatByCard(state, room, cardID);
			if (initialSeatID !== void 0) bindInitialCardID(state, cardID, initialSeatID);
		});
		convergeInitialSeats(state);
	}
	function commitDuoQiMove(room, event) {
		const state = getDuoQiState(room);
		commitRandomHandCandidates(state, event);
		finishRandomHandGroupsAfterGainAll(state, event);
	}
	function finishRandomHandGroupsAfterGainAll(state, event) {
		if (!state || state.pendingRandomHandGroups.length === 0) return;
		if (event.protocol.SpellID !== 3730 || getMoveSubZone(event.from) !== "hand" || !Number.isFinite(getMoveSeat(event.from))) return;
		const activation = state.activations.get(DUO_QI_GAIN_ALL_SPELL_ID);
		if (!activation || !activationMatchesMove(activation, event)) return;
		state.pendingRandomHandGroups = state.pendingRandomHandGroups.filter((group) => group.ownerSeatID !== activation.ownerSeatID || group.targetSeatID !== activation.targetSeatID);
	}
	function commitRandomHandCandidates(state, event) {
		if (!state || state.pendingRandomHandGroups.length === 0) return;
		const metadata = event.options.pluginMeta?.duoQi;
		const sequence = metadata?.sequence;
		const group = state.pendingRandomHandGroups.find((candidate) => candidate.sequence === sequence);
		if (!group) return;
		const candidateIDs = metadata?.candidateIDs;
		if (!Array.isArray(candidateIDs)) return;
		getPositiveIDs(candidateIDs).forEach((cardID) => {
			if (state.allCardIDs.has(cardID) && !state.initialSeatByCardID.has(cardID)) group.candidateCardIDs.add(cardID);
		});
	}
	var DUO_QI_IGNORED_COMMIT_EVENT_TYPES = new Set([
		"showCards",
		"revealPublicCandidate",
		"shuffleDiscardIntoPile",
		"noop",
		"resolveConstraints"
	]);
	var duoQiEntitySafetyPlugin = {
		id: "duoQiEntitySafety",
		priority: -10,
		decorateMove: decorateDuoQiEntitySafety
	};
	var duoQiPlugin = {
		id: "duoQi",
		priority: -10,
		decorateMove: decorateDuoQiKnownMove,
		afterMoveCommitted(event, room) {
			if (!DUO_QI_IGNORED_COMMIT_EVENT_TYPES.has(event.type)) commitDuoQiMove(room, event);
		},
		onCardsRevealed: (ids, room) => observeDuoQiKnownCardIDs(room, ids),
		onProtocolEvent(event, room) {
			if (event.type === "useSpell") recordDuoQiActivation(room.game, event.message);
			if (event.type === "roleData" && event.message.DataID === 8 && event.message.Datas?.[0] === 3730) recordDuoQiRoleDataTarget(room.game, event.message);
			if (event.type === "choice" && event.message.Type === 72 && event.message.Datas?.length) {
				const game = room.game;
				if (game.isGameStart && !game.round && !game.phase) initializeDuoQiState(game, event.message.Datas);
			}
		},
		onDeckInitialized: (room) => room.deleteSkillState(DUO_QI_STATE_KEY)
	};
	var duoQiMovePlugin = {
		id: "duoQiMove",
		spellIDs: [DUO_QI_GAIN_ALL_SPELL_ID, DUO_QI_RANDOM_GAIN_SPELL_ID],
		decorateMove: decorateDuoQiMove
	};
	var FEN_CHAO_SPELL_ID = 3752;
	var FEN_CHAO_CARD_SPELL_IDS = new Set([
		1,
		8,
		9,
		10,
		83
	]);
	function decorateFenChao(event, room) {
		const move = event.protocol;
		if (hasPositiveID(event.cardIDs) || move.FromZone !== PROTOCOL_ZONE.DISCARD || move.ToZone !== PROTOCOL_ZONE.HAND || move.MoveType !== MOVE_TYPE.GAIN || move.FromPosition !== 65282) return event;
		const cardCount = getCount(event);
		if (cardCount === 0) return event;
		const sourceCards = [];
		for (const card of room.getZone("discard").cards) {
			if (!FEN_CHAO_CARD_SPELL_IDS.has(card.spellId)) continue;
			sourceCards.push(card);
			if (sourceCards.length === cardCount) break;
		}
		if (sourceCards.length === 0) return event;
		return patchEvent(event, { options: {
			sourceCards,
			combinationID: nextGroupID(room, FEN_CHAO_SPELL_ID, "fenchao_discard_candidate")
		} });
	}
	var fenChaoPlugin = {
		id: "fenChao",
		spellIDs: [FEN_CHAO_SPELL_ID],
		decorateMove: decorateFenChao
	};
	function normalizePublicPosition(position) {
		if (position === 0 || position === "bottom") return "bottom";
		if (position === 65280 || position === "top") return "top";
		return "random";
	}
	function getPublicCandidateLabel(zone, position, count) {
		const zoneName = zone === "pile" ? "牌堆" : zone;
		const normalizedPosition = normalizePublicPosition(position);
		const countText = count ?? "未知";
		if (normalizedPosition === "top") return `${zoneName}顶前${countText}张`;
		if (normalizedPosition === "bottom") return `${zoneName}底${countText}张`;
		return `${zoneName}随机${countText}张`;
	}
	function createPublicCandidate(zone, position, count) {
		const normalizedPosition = normalizePublicPosition(position);
		return {
			zone,
			position: normalizedPosition,
			count,
			label: getPublicCandidateLabel(zone, normalizedPosition, count)
		};
	}
	var PROTOCOL_PILE_ZONE = 1;
	var PROTOCOL_HAND_ZONE = 5;
	var PILE_TOP_REVEAL_TARGET = Object.freeze({
		type: "public",
		zoneName: "pile",
		reposition: true,
		cardIDsTopFirst: true
	});
	var protocolRevealsPlugin = {
		id: "protocolReveals",
		onProtocolEvent(event) {
			if (event.type === "targetNotice") {
				const { SpellID, Param, Params, SrcSeatID, targetSeatID } = event.message;
				if (FULL_HAND_ROLE_OPT_SPELL_IDS.has(SpellID)) {
					if (targetSeatID === void 0 || targetSeatID === 255 || !Params?.length) return;
					return {
						type: "reveal",
						target: {
							type: "player",
							seatID: targetSeatID,
							fullHand: true
						},
						cardIDs: Params
					};
				}
				if (PARTIAL_HAND_ROLE_OPT_SPELL_IDS.has(SpellID)) {
					if (targetSeatID === void 0 || targetSeatID === 255) return;
					if (Param !== 0 || !Params?.length) return;
					return {
						type: "reveal",
						target: {
							type: "player",
							seatID: targetSeatID
						},
						cardIDs: Params
					};
				}
				if (SpellID === 943 && Param === 0 && Params?.length === 1) return {
					type: "reveal",
					target: PILE_TOP_REVEAL_TARGET,
					cardIDs: Params
				};
				if (SpellID === 898 && SrcSeatID !== void 0 && SrcSeatID !== 255 && Param === 0 && Params?.length > 2) return {
					type: "reveal",
					target: {
						type: "player",
						seatID: SrcSeatID
					},
					cardIDs: Params.slice(1, Params[0] + 1)
				};
				return;
			}
			if (event.type === "choice") {
				const { Datas, SeatID, SpellID, Type } = event.message;
				if (!Array.isArray(Datas)) return;
				if (SpellID === 3659 && SeatID !== void 0) return {
					type: "revealInZone",
					protocolZone: {
						id: SeatID,
						zone: PROTOCOL_HAND_ZONE
					},
					cardIDs: Datas
				};
				if (SpellID === 3868 && Type === 50) return {
					type: "revealInZone",
					protocolZone: {
						id: 255,
						zone: PROTOCOL_PILE_ZONE
					},
					cardIDs: Datas
				};
				if (SpellID === 7009 && Type === 30 && Datas.length > 0) return {
					type: "revealInZone",
					protocolZone: {
						id: 255,
						zone: PROTOCOL_PILE_ZONE
					},
					cardIDs: Datas
				};
				if (SpellID === 3336 && Type === 50) return {
					type: "revealInZone",
					protocolZone: {
						id: 255,
						zone: PROTOCOL_PILE_ZONE,
						pos: 0
					},
					cardIDs: [...Datas].reverse()
				};
			}
		}
	};
	function planExchangeKnownCards(room, cardIDs, candidates) {
		const cards = [];
		const selected = new Set();
		const anonymousTargets = candidates.filter((card) => card.isAnonymous);
		const plannedCardsByID = new Map();
		const commits = [];
		for (const cardID of getPositiveIDs(cardIDs)) {
			const existing = candidates.find((card) => card.id === cardID);
			const planned = plannedCardsByID.get(cardID);
			const target = anonymousTargets[0] ?? null;
			const card = existing ?? planned ?? room.probeMaterialize(cardID, target);
			if (!card || !candidates.includes(card) || selected.has(card)) continue;
			const materialize = !existing && !planned && card === target;
			if (materialize) {
				anonymousTargets.shift();
				plannedCardsByID.set(cardID, card);
			}
			selected.add(card);
			cards.push(card);
			commits.push({
				card,
				cardID,
				materialize
			});
		}
		return {
			cards,
			commits
		};
	}
	function commitExchangeKnownCards(room, plan) {
		if (!plan.commits.every(({ card, cardID, materialize }) => materialize ? room.probeMaterialize(cardID, card) === card : card.id === cardID)) return false;
		plan.commits.forEach(({ card, cardID, materialize }) => {
			if (materialize) {
				room.materialize(cardID, card);
				return;
			}
			card.confirmKnown();
		});
		return true;
	}
	function splitExchangeCards(cards) {
		const knownIDs = [];
		const unknownCards = [];
		cards.forEach((card) => {
			if (card.isKnown === true && card.id > 0) {
				knownIDs.push(card.id);
				return;
			}
			unknownCards.push(card);
		});
		return {
			knownIDs,
			unknownCards
		};
	}
	function getExchangeSourceCards(cardIDs, cards) {
		const knownIDs = new Set(getPositiveIDs(cardIDs));
		return cards.filter((card) => !knownIDs.has(card.id));
	}
	function clearExchangeBatches(room, keys) {
		for (const key of keys) if (key !== null) room.publicZones.deleteExchangeBatch(key);
	}
	var GUAN_XU_STATE_KEY = "guanXuExchange";
	var GUAN_XU_SPELL_IDS = new Set([987, 988]);
	var guanXuState = defineSkillState(GUAN_XU_STATE_KEY);
	function getBatch$1(room, spellID) {
		return guanXuState.read(room)?.bySpell[String(spellID)];
	}
	function clearBatch$1(room, spellID) {
		const state = guanXuState.read(room);
		if (!state) return;
		clearExchangeBatches(room, Object.values(state.bySpell[String(spellID)]?.buckets ?? {}).map((bucket) => bucket.batchKey));
		deleteSpellState(room, GUAN_XU_STATE_KEY, spellID);
	}
	function clearBatchIfEmpty(room, spellID, batch) {
		if (Object.keys(batch.buckets).length === 0) clearBatch$1(room, spellID);
	}
	function getHandCards(room, seatID) {
		return room.refreshPlayerSnapshot().filter((card) => card.subZone === "hand" && card.seats.has(seatID));
	}
	function selectCardsForKnownMove(event, room, candidates) {
		const count = getCount(event);
		const protocolKnownCount = getPositiveIDs(event.cardIDs ?? []).length;
		const knownResolution = planExchangeKnownCards(room, event.cardIDs, candidates);
		const selected = [...knownResolution.cards];
		if (selected.length !== protocolKnownCount) return {
			cards: [],
			knownResolution
		};
		const selectedSet = new Set(selected);
		candidates.forEach((card) => {
			if (selected.length >= count || selectedSet.has(card) || card.isKnown === true) return;
			selectedSet.add(card);
			selected.push(card);
		});
		return {
			cards: selected.slice(0, count),
			knownResolution
		};
	}
	function stagePileToExchange$1(event, room, spellID) {
		const move = event.protocol;
		const count = getCount(event);
		const pileBucketID = move.ToID;
		const selectedCards = room.getZone("pile").cards.slice(-count);
		if (!(count > 0) || !Number.isFinite(pileBucketID) || selectedCards.length !== count) {
			clearBatch$1(room, spellID);
			return event;
		}
		const knownResolution = planExchangeKnownCards(room, event.cardIDs, selectedCards);
		if (knownResolution.cards.length !== getPositiveIDs(event.cardIDs).length || !commitExchangeKnownCards(room, knownResolution)) {
			clearBatch$1(room, spellID);
			return event;
		}
		clearBatch$1(room, spellID);
		const batchKey = `${spellID}:pile:${pileBucketID}`;
		room.publicZones.getExchangeBatch(batchKey).stage(selectedCards);
		guanXuState.ensure(room, () => ({ bySpell: {} })).bySpell[String(spellID)] = {
			buckets: { [String(pileBucketID)]: {
				batchKey,
				expectedCount: count
			} },
			pileRangeCards: new Set(),
			pileBucketID,
			spellID
		};
		return patchEvent(event, {
			from: event.from.type === "public" ? {
				...event.from,
				position: POSITION_TOP
			} : event.from,
			options: { sourceCards: getExchangeSourceCards(event.cardIDs, selectedCards) }
		});
	}
	function stageHandToExchange$1(event, room, spellID) {
		const move = event.protocol;
		const batch = getBatch$1(room, spellID);
		const fromSeat = move.FromID;
		const bucketID = move.ToID;
		if (!batch || !Number.isFinite(fromSeat) || !Number.isFinite(bucketID)) return event;
		const selection = selectCardsForKnownMove(event, room, getHandCards(room, fromSeat));
		if (selection.cards.length !== getCount(event) || !commitExchangeKnownCards(room, selection.knownResolution)) {
			clearBatch$1(room, spellID);
			return event;
		}
		const selectedCards = selection.cards;
		const batchKey = `${spellID}:seat:${bucketID}`;
		room.publicZones.getExchangeBatch(batchKey).stage(selectedCards);
		batch.buckets[String(bucketID)] = {
			batchKey,
			expectedCount: getCount(event)
		};
		const sourceCards = getExchangeSourceCards(event.cardIDs, selectedCards);
		return patchEvent(event, { options: { ...sourceCards.length > 0 ? { sourceCards } : {} } });
	}
	function transferExchangeBucket(event, room, spellID) {
		const move = event.protocol;
		const batch = getBatch$1(room, spellID);
		const fromKey = String(move.FromID);
		const toKey = String(move.ToID);
		const sourceBucket = batch?.buckets[fromKey];
		const targetBucket = batch?.buckets[toKey];
		if (!batch || !sourceBucket || !targetBucket || fromKey === toKey) return event;
		const sourceBatch = room.publicZones.getExchangeBatch(sourceBucket.batchKey);
		const targetBatch = room.publicZones.getExchangeBatch(targetBucket.batchKey);
		const exchangeCards = sourceBatch.cards;
		const selection = selectCardsForKnownMove(event, room, exchangeCards);
		if (selection.cards.length !== getCount(event) || !commitExchangeKnownCards(room, selection.knownResolution)) return event;
		const selectedCards = selection.cards;
		const targetIsPileBucket = move.ToID === batch.pileBucketID;
		const insertedAtExactPosition = sourceBatch.transferTo(targetBatch, selectedCards, targetIsPileBucket ? move.ToPosition : POSITION_RANDOM);
		if (move.FromID === batch.pileBucketID) selectedCards.forEach((card) => batch.pileRangeCards.delete(card));
		if (targetIsPileBucket) selectedCards.forEach((card) => {
			if (insertedAtExactPosition) {
				batch.pileRangeCards.delete(card);
				return;
			}
			batch.pileRangeCards.add(card);
		});
		const sourceCards = getExchangeSourceCards(event.cardIDs, selectedCards);
		return patchEvent(event, { options: { ...sourceCards.length > 0 ? { sourceCards } : {} } });
	}
	function returnBucketToPile(event, room, spellID) {
		const move = event.protocol;
		const batch = getBatch$1(room, spellID);
		const bucketKey = String(move.FromID);
		const bucket = batch?.buckets[bucketKey];
		if (!batch || !bucket || move.FromID !== batch.pileBucketID) return event;
		const cardsBottomFirst = room.publicZones.getExchangeBatch(bucket.batchKey).cards;
		if (cardsBottomFirst.length !== getCount(event) || cardsBottomFirst.length !== bucket.expectedCount) return event;
		const protocolKnownIDs = getPositiveIDs(event.cardIDs ?? []);
		const protocolKnownIDSet = new Set(protocolKnownIDs);
		const hasCompletePileOrder = protocolKnownIDs.length === cardsBottomFirst.length && protocolKnownIDSet.size === cardsBottomFirst.length && cardsBottomFirst.every((card) => protocolKnownIDSet.has(card.id));
		const pileCandidate = createPublicCandidate("pile", POSITION_TOP, bucket.expectedCount);
		const postMovePublicCandidates = hasCompletePileOrder ? [] : cardsBottomFirst.filter((card) => batch.pileRangeCards.has(card) && card.id > 0 && card.isKnown === true).map((card) => ({
			card,
			candidate: pileCandidate
		}));
		room.publicZones.deleteExchangeBatch(bucket.batchKey);
		delete batch.buckets[bucketKey];
		clearBatchIfEmpty(room, spellID, batch);
		return patchEvent(event, {
			to: event.to.type === "public" ? {
				...event.to,
				position: POSITION_TOP
			} : event.to,
			options: {
				sourceCards: getExchangeSourceCards(event.cardIDs, cardsBottomFirst),
				...postMovePublicCandidates.length > 0 ? { postMovePublicCandidates } : {}
			}
		});
	}
	function returnBucketToHand(event, room, spellID) {
		const move = event.protocol;
		const batch = getBatch$1(room, spellID);
		const bucketKey = String(move.FromID);
		const bucket = batch?.buckets[bucketKey];
		if (!batch || !bucket || move.FromID === batch.pileBucketID) return event;
		const cards = room.publicZones.getExchangeBatch(bucket.batchKey).cards;
		if (cards.length !== getCount(event) || cards.length !== bucket.expectedCount) return event;
		const knownIDSet = new Set([...getPositiveIDs(event.cardIDs ?? []), ...cards.filter((card) => card.isKnown === true && card.id > 0).map((card) => card.id)]);
		const sourceCards = cards.filter((card) => !knownIDSet.has(card.id));
		room.publicZones.deleteExchangeBatch(bucket.batchKey);
		delete batch.buckets[bucketKey];
		clearBatchIfEmpty(room, spellID, batch);
		return patchEvent(event, { options: { ...sourceCards.length > 0 ? { sourceCards } : {} } });
	}
	function isGuanXuSpellID(spellID) {
		return GUAN_XU_SPELL_IDS.has(spellID);
	}
	function decorateGuanXu(event, room) {
		const move = event.protocol;
		const spellID = move.SpellID;
		if (!isGuanXuSpellID(spellID)) return event;
		if (event.moveType !== MOVE_TYPE.EXCHANGE) return event;
		const fromZone = move.FromZone;
		const toZone = move.ToZone;
		if (fromZone === 1 && toZone === 10) return stagePileToExchange$1(event, room, spellID);
		if (fromZone === 5 && toZone === 10) return stageHandToExchange$1(event, room, spellID);
		if (fromZone === 10 && toZone === 10) return transferExchangeBucket(event, room, spellID);
		if (fromZone === 10 && toZone === 1) return returnBucketToPile(event, room, spellID);
		if (fromZone === 10 && toZone === 5) return returnBucketToHand(event, room, spellID);
		return event;
	}
	var guanXuPlugin = {
		id: "guanXu",
		spellIDs: [987, 988],
		excludesGenericHandExchange: true,
		decorateMove: decorateGuanXu,
		onProtocolEvent(event) {
			if (event.type !== "targetNotice" || !isGuanXuSpellID(event.message.SpellID)) return;
			const { Param, Params, targetSeatID } = event.message;
			if (targetSeatID === void 0 || Param !== 1 || !Params || Params.length <= 2) return;
			const pileCount = Number(Params[0]) || 0;
			const handCount = Number(Params[1]) || 0;
			const intents = [];
			if (pileCount > 0) intents.push({
				type: "reveal",
				target: PILE_TOP_REVEAL_TARGET,
				cardIDs: Params.slice(2, 2 + pileCount)
			});
			if (handCount > 0 && targetSeatID !== 255) intents.push({
				type: "reveal",
				target: {
					type: "player",
					seatID: targetSeatID
				},
				cardIDs: Params.slice(2 + pileCount, 2 + pileCount + handCount)
			});
			return intents;
		}
	};
	function deferGuiFuMove(room, raw, move) {
		const previous = room.readSkillState(GUI_FU_ROLE_DATA_ID);
		if (previous) {
			room.deleteSkillState(GUI_FU_ROLE_DATA_ID);
			if (trackerLogger.enabled !== false) trackerLogger.warn("诡伏移动未收到相邻角色数据，已丢弃待补全移动", {
				previous,
				next: move
			});
		}
		const fromZone = move.FromZone;
		const cardIDs = move.CardIDs;
		if (move.SpellID !== 3709 || move.MoveType !== MOVE_TYPE.GAIN || fromZone !== 1 && fromZone !== 2 || move.ToZone !== 5 || move.ToID == null || move.ToID === 255 || move.CardCount <= 0 || cardIDs.some((cardID) => cardID > 0)) return false;
		room.setSkillState(GUI_FU_ROLE_DATA_ID, {
			raw,
			patched: move
		});
		return true;
	}
	function completeGuiFuMove(room, seatID, cardIDs) {
		const pending = room.readSkillState(GUI_FU_ROLE_DATA_ID);
		if (!pending) return null;
		room.deleteSkillState(GUI_FU_ROLE_DATA_ID);
		const { raw, patched } = pending;
		const count = patched.CardCount;
		const gainedIDs = cardIDs.filter((cardID) => !isHeldGuiFuCard(room, seatID, cardID));
		if (patched.ToID !== seatID || gainedIDs.length !== count || new Set(gainedIDs).size !== count || patched.FromZone === 2 && !hasDiscardSourceCards(room, gainedIDs)) {
			if (trackerLogger.enabled !== false) trackerLogger.warn("诡伏相邻角色数据与待补全移动不匹配，已取消移动", {
				pending,
				seatID,
				cardIDs
			});
			return null;
		}
		return {
			raw,
			patched: {
				...patched,
				CardIDs: gainedIDs
			}
		};
	}
	function isHeldGuiFuCard(room, seatID, cardID) {
		const locations = room.cardIndex.get(cardID)?.getPossibleLocations() ?? [];
		const location = locations[0];
		return locations.length === 1 && location.type === "player" && location.seatID === seatID && location.subZone === "hand";
	}
	function hasDiscardSourceCards(room, cardIDs) {
		const discard = room.getZone("discard");
		return cardIDs.every((cardID) => {
			const card = room.cardIndex.get(cardID);
			return card?.location === "discard" && card.isKnown && discard.cards.includes(card);
		});
	}
	function parseGuiFuCardIDs(datas) {
		if (!Array.isArray(datas)) return [];
		const count = datas[0];
		const cardIDs = datas.slice(1, count + 1);
		return cardIDs.length === count && cardIDs.every((cardID) => cardID > 0) ? cardIDs : [];
	}
	var guiFuPlugin = {
		id: "guiFu",
		priority: -10,
		beforeNormalizeMove(patched, raw, room) {
			if (deferGuiFuMove(room, raw, patched)) return "defer";
		},
		onProtocolEvent(event, room) {
			if (event.type !== "roleData" || event.message.DataID !== 3709) return;
			const { SeatID, Datas } = event.message;
			if (SeatID == null || SeatID === 255 || room.mySeatID == null || SeatID === room.mySeatID) return;
			const move = completeGuiFuMove(room, SeatID, parseGuiFuCardIDs(Datas));
			if (move) return {
				type: "move",
				move
			};
		},
		onDeckInitialized: (room) => room.deleteSkillState(GUI_FU_ROLE_DATA_ID)
	};
	var HAND_EXCHANGE_STATE_KEY = "handExchangeBatches";
	var handExchangeState = defineSkillState(HAND_EXCHANGE_STATE_KEY);
	function resolveSpellID(event) {
		const spellID = event.protocol.SpellID;
		return Number.isFinite(spellID) ? spellID : 0;
	}
	function ensureRoomExchangeState(room) {
		return handExchangeState.ensure(room, () => ({
			bySpell: {},
			nextBatchSeq: 0
		}));
	}
	function ensureSpellExchangeState(room, spellID) {
		const roomState = ensureRoomExchangeState(room);
		const key = String(spellID);
		if (!roomState.bySpell[key]) roomState.bySpell[key] = {
			batches: {},
			candidateRecords: new Map()
		};
		return roomState.bySpell[key];
	}
	function readSpellExchangeState(room, spellID) {
		return handExchangeState.read(room)?.bySpell[String(spellID)];
	}
	function clearSpellExchangeStateIfEmpty(room, spellID) {
		const roomState = handExchangeState.read(room);
		if (!roomState) return;
		const state = roomState.bySpell[String(spellID)];
		if (state && (Object.keys(state.batches).length > 0 || state.candidateRecords.size > 0)) return;
		deleteSpellState(room, HAND_EXCHANGE_STATE_KEY, spellID);
	}
	function getPlayerHandCards(room, seatID) {
		return room.refreshPlayerSnapshot().filter((card) => card.subZone === "hand" && card.seats.has(seatID));
	}
	function isHandCandidate(candidate, seatID) {
		return candidate.type === "player" && candidate.subZone === "hand" && candidate.seatID === seatID;
	}
	function isBatchCandidate(candidate) {
		return candidate.type === "outside" && candidate.zone === "exchange" && Boolean(candidate.batchID);
	}
	function createCandidateRecord(card) {
		if (card.locationCandidates.length <= 1) return null;
		return {
			card,
			spellID: card.spellID,
			subZone: card.subZone
		};
	}
	function projectCandidateRecord(room, record) {
		const candidates = record.card.locationCandidates;
		const hasPlayerCandidate = candidates.some((candidate) => candidate.type === "player");
		const hasBatchCandidate = candidates.some(isBatchCandidate);
		if (hasPlayerCandidate || hasBatchCandidate) room.clearCardsFromPublicZones([record.card]);
		if (hasPlayerCandidate) {
			record.card.subZone = record.subZone;
			record.card.spellID = record.spellID;
		} else if (hasBatchCandidate) {
			record.card.location = "exchange";
			record.card.subZone = null;
			record.card.spellID = null;
		}
		room.notifyCardChanged(record.card, { type: "hand-exchange-candidate-projected" });
	}
	function stageCandidateAlternatives(room, state, handCards, fromSeat, batchID, protocolKnownIDs) {
		handCards.forEach((card) => {
			if (protocolKnownIDs.has(card.id) || state.candidateRecords.has(card)) return;
			if (!(card.isKnown === true && card.id > 0)) return;
			const record = createCandidateRecord(card);
			if (record && card.locationCandidates.some((candidate) => isHandCandidate(candidate, fromSeat))) state.candidateRecords.set(card, record);
		});
		const stagedCandidates = new Set();
		state.candidateRecords.forEach((record) => {
			let staged = false;
			const nextCandidates = record.card.locationCandidates.map((candidate) => {
				if (!isHandCandidate(candidate, fromSeat)) return candidate;
				staged = true;
				return {
					type: "outside",
					zone: "exchange",
					batchID
				};
			});
			if (!staged) return;
			stagedCandidates.add(record.card);
			record.card.setLocationCandidates(nextCandidates, "handExchange:candidateStage");
			projectCandidateRecord(room, record);
		});
		return stagedCandidates;
	}
	function returnCandidateAlternatives(room, state, batchID, toSeat, protocolKnownIDs, revealsWholeBatch) {
		const logicallyResolvedKnownIDs = new Set();
		state.candidateRecords.forEach((record, card) => {
			const currentCandidates = card.locationCandidates;
			const belongsToBatch = currentCandidates.some((candidate) => isBatchCandidate(candidate) && candidate.batchID === batchID);
			if (protocolKnownIDs.has(card.id) && belongsToBatch) {
				card.setLocationCandidates([{
					type: "player",
					seatID: toSeat,
					subZone: "hand",
					spellID: null
				}], "handExchange:candidateKnownReturn");
				projectCandidateRecord(room, record);
				state.candidateRecords.delete(card);
				logicallyResolvedKnownIDs.add(card.id);
				return;
			}
			let returned = false;
			const nextCandidates = currentCandidates.map((candidate) => {
				if (!isBatchCandidate(candidate) || candidate.batchID !== batchID) return candidate;
				returned = true;
				if (revealsWholeBatch) return null;
				return {
					type: "player",
					seatID: toSeat,
					subZone: "hand",
					spellID: null
				};
			}).filter((candidate) => candidate !== null);
			if (!returned) return;
			card.setLocationCandidates(nextCandidates, "handExchange:candidateReturn");
			projectCandidateRecord(room, record);
			if (nextCandidates.length === 0 || !nextCandidates.some(isBatchCandidate)) state.candidateRecords.delete(card);
		});
		return logicallyResolvedKnownIDs;
	}
	function nextBatchID(roomState, spellID, fromSeat) {
		return `${spellID}:${fromSeat}:${++roomState.nextBatchSeq}`;
	}
	function isWholeHandExchangeStage(event, room, fromSeat, handCards) {
		const cardCount = getCount(event);
		const player = room.getPlayer(fromSeat);
		if (cardCount === 0) return handCards.length === 0 && player?.hasObservedHandCount === true && player.observedHandCount === 0;
		if (handCards.length === 0) return false;
		if (player?.hasObservedHandCount === true) return cardCount === player.observedHandCount;
		return cardCount === handCards.length;
	}
	function alignProtocolKnownCards(event, cards) {
		const protocolKnownIDs = new Set(getPositiveIDs(event.cardIDs ?? []));
		if (protocolKnownIDs.size > 0) cards.forEach((card) => {
			if (protocolKnownIDs.has(card.id) && card.isKnown !== true) card.confirmKnown();
		});
	}
	function buildExchangePatch(event, room, cards, spellID, label, hasCandidateAlternatives = false, logicallyResolvedKnownIDs = new Set(), moveOnlyStagedCards = false) {
		const { knownIDs: stagedKnownIDs, unknownCards } = splitExchangeCards(cards);
		const protocolKnownIDs = getPositiveIDs(event.cardIDs ?? []).filter((id) => !logicallyResolvedKnownIDs.has(id));
		const knownIDs = Array.from(new Set([...stagedKnownIDs, ...protocolKnownIDs]));
		const protocolCardCount = getCount(event);
		const separatesEntityMovement = hasCandidateAlternatives || moveOnlyStagedCards;
		const cardCount = separatesEntityMovement ? cards.length : Math.max(protocolCardCount, cards.length);
		const isPureBatch = cards.length > 0 && (knownIDs.length === 0 || unknownCards.length === 0);
		return patchEvent(event, {
			cardIDs: knownIDs,
			options: {
				...unknownCards.length > 0 ? { sourceCards: unknownCards } : {},
				cardCount,
				...separatesEntityMovement ? { handMoveCount: protocolCardCount } : {},
				...isPureBatch ? { combinationID: nextGroupID(room, spellID, label) } : {}
			}
		});
	}
	function stageHandToExchange(event, room, spellID) {
		const fromSeat = event.protocol.FromID;
		if (!Number.isFinite(fromSeat)) return event;
		const handCards = getPlayerHandCards(room, fromSeat);
		if (!isWholeHandExchangeStage(event, room, fromSeat, handCards)) return event;
		alignProtocolKnownCards(event, handCards);
		const roomState = ensureRoomExchangeState(room);
		const state = ensureSpellExchangeState(room, spellID);
		const batchKey = String(fromSeat);
		const batchStack = state.batches[batchKey] ?? [];
		const batchID = nextBatchID(roomState, spellID, fromSeat);
		const stagedCandidates = stageCandidateAlternatives(room, state, handCards, fromSeat, batchID, new Set(getPositiveIDs(event.cardIDs ?? [])));
		const batchCards = handCards.filter((card) => !stagedCandidates.has(card));
		room.publicZones.getExchangeBatch(batchID).stage([...batchCards, ...stagedCandidates]);
		batchStack.push({
			batchID,
			hasCandidateAlternatives: stagedCandidates.size > 0,
			fromSeat,
			spellID
		});
		state.batches[batchKey] = batchStack;
		if (handCards.length === 0 && stagedCandidates.size === 0) return event;
		return buildExchangePatch(event, room, batchCards, spellID, "hand_exchange_stage", stagedCandidates.size > 0);
	}
	function returnExchangeBatchToHand(event, room, spellID) {
		const move = event.protocol;
		const batchKey = String(move.FromID);
		const state = readSpellExchangeState(room, spellID);
		const batchStack = state?.batches[batchKey];
		const batch = batchStack?.pop();
		if (!batch || !state || !batchStack) return event;
		const stagedCards = room.publicZones.getExchangeBatch(batch.batchID).cards;
		if (batchStack.length === 0) delete state.batches[batchKey];
		const protocolKnownIDs = new Set(getPositiveIDs(event.cardIDs ?? []));
		const protocolCardCount = getCount(event);
		const revealsWholeBatch = protocolCardCount > 0 && protocolKnownIDs.size >= protocolCardCount;
		const logicallyResolvedKnownIDs = returnCandidateAlternatives(room, state, batch.batchID, move.ToID, protocolKnownIDs, revealsWholeBatch);
		clearSpellExchangeStateIfEmpty(room, spellID);
		room.publicZones.deleteExchangeBatch(batch.batchID);
		alignProtocolKnownCards(event, stagedCards);
		return buildExchangePatch(event, room, stagedCards, spellID, "hand_exchange_return", batch.hasCandidateAlternatives, logicallyResolvedKnownIDs, true);
	}
	function decorateHandExchange(event, room) {
		const move = event.protocol;
		if (event.moveType !== MOVE_TYPE.EXCHANGE) return event;
		const fromZone = move.FromZone;
		const toZone = move.ToZone;
		const spellID = resolveSpellID(event);
		if (fromZone === 5 && toZone === 10) return stageHandToExchange(event, room, spellID);
		if (fromZone === 10 && toZone === 5) return returnExchangeBatchToHand(event, room, spellID);
		return event;
	}
	function createHandExchangePlugin(excludedPlugins) {
		const excludedSpellIDs = new Set(excludedPlugins.filter((plugin) => plugin.excludesGenericHandExchange).flatMap((plugin) => (plugin.spellIDs ?? []).filter((id) => typeof id === "number")));
		return {
			id: "genericMove",
			priority: -10,
			decorateMove(event, room) {
				if (excludedSpellIDs.has(event.protocol.SpellID)) return event;
				return decorateHandExchange(event, room);
			}
		};
	}
	function parseJieLiNotice(msg) {
		const { Params, SeatID, SrcSeatID, targetSeatID } = msg;
		if (targetSeatID === void 0 || !Array.isArray(Params) || Params.length === 0) return null;
		const actorSeat = SrcSeatID ?? SeatID;
		const targetSeat = targetSeatID;
		const [pileCount, handCount] = Params;
		if (!Number.isInteger(pileCount) || pileCount <= 0) return null;
		if (Params.length === 1) return {
			actorSeat,
			targetSeat,
			pileCount,
			hasFullInformation: false,
			pileCardIDs: null,
			handCardIDs: null
		};
		if (!Number.isInteger(handCount) || handCount < 0 || Params.length !== 2 + pileCount + handCount) return null;
		return {
			actorSeat,
			targetSeat,
			pileCount,
			hasFullInformation: true,
			pileCardIDs: Params.slice(2, 2 + pileCount),
			handCardIDs: Params.slice(2 + pileCount)
		};
	}
	var JIE_LI_SPELL_ID = 3483;
	var jieLiState = defineSkillState(JIE_LI_SPELL_ID);
	function getBatch(room) {
		return jieLiState.read(room)?.batch;
	}
	function clearJieLiState(room) {
		jieLiState.clear(room);
	}
	function recordJieLiContext(room, data) {
		const state = jieLiState.ensure(room, () => ({}));
		state.context = data;
		delete state.batch;
		delete state.observerBatch;
	}
	function recordJieLiSelection(room, data) {
		const batch = getBatch(room);
		if (!batch || batch.actorSeat !== data.actorSeat || batch.targetSeat !== data.targetSeat || batch.handCards.length !== data.handCardIDs.length || data.handCardIDs.length !== data.pileCardIDs.length) return false;
		const handCardByID = new Map(batch.handCards.map((card) => [card.id, card]));
		const pileSlotByProtocolID = new Map(batch.pileProtocolCardIDs.map((cardID, index) => [cardID, batch.pileSlots[index]]));
		const handToPileCards = data.handCardIDs.map((cardID) => handCardByID.get(cardID)).filter((card) => Boolean(card));
		const pileToHandSlots = data.pileCardIDs.map((cardID) => pileSlotByProtocolID.get(cardID)).filter((card) => Boolean(card));
		if (handToPileCards.length !== data.handCardIDs.length || pileToHandSlots.length !== data.pileCardIDs.length || new Set(handToPileCards).size !== handToPileCards.length || new Set(pileToHandSlots).size !== pileToHandSlots.length) return false;
		batch.selection = {
			handToPileCards,
			pileToHandCardIDs: data.pileCardIDs.slice(),
			pileToHandSlots
		};
		return true;
	}
	function handleJieLiChoice(room, msg) {
		const { Datas, Type } = msg;
		if (Type !== 53 || !Array.isArray(Datas) || room.mySeatID !== Datas[1]) return false;
		const [actorSeat, targetSeat, handCount] = Datas;
		const handEnd = 3 + handCount;
		const pileStart = handEnd + 1;
		const pileCount = Datas[handEnd];
		if (!Number.isInteger(handCount) || !Number.isInteger(pileCount) || handCount <= 0 || pileCount <= 0 || handCount !== pileCount || Datas.length !== pileStart + pileCount) return false;
		return recordJieLiSelection(room, {
			actorSeat,
			targetSeat,
			handCardIDs: Datas.slice(3, handEnd),
			pileCardIDs: Datas.slice(pileStart, pileStart + pileCount)
		});
	}
	function resolveViewMode(room, eventActorSeat) {
		const context = jieLiState.read(room)?.context;
		const actorSeat = eventActorSeat != null && eventActorSeat !== 255 ? eventActorSeat : context?.actorSeat ?? null;
		if (actorSeat !== null && room.mySeatID === actorSeat) return "default";
		if (context && actorSeat === context.actorSeat && room.mySeatID === context.targetSeat) return "target-limited";
		if (context && actorSeat === context.actorSeat && room.mySeatID !== void 0 && room.mySeatID !== context.actorSeat && room.mySeatID !== context.targetSeat) return context.hasFullInformation ? "default" : "observer-limited";
		return "skip";
	}
	function noOp(event) {
		return patchEvent(event, { type: "noop" });
	}
	function resolveOnlyMove(event) {
		return patchEvent(event, { type: "resolveConstraints" });
	}
	function failObserverInference(event, room) {
		clearJieLiState(room);
		return noOp(event);
	}
	function collectObserverTargetHandCards(room, targetSeat) {
		const knownHandCards = room.locationIndex.knownHandBySeat.get(targetSeat) ?? [];
		const candidateHandCards = room.locationIndex.candidateHandBySeat.get(targetSeat) ?? [];
		return Array.from(new Set([...knownHandCards, ...candidateHandCards])).filter((card) => card.id > 0 && card.isKnown === true);
	}
	function hasTargetHandBranch(card, targetSeat) {
		const locationCandidates = card.locationCandidates;
		if (locationCandidates.length > 0) return locationCandidates.some((candidate) => candidate.type === "player" && candidate.seatID === targetSeat && candidate.subZone === "hand");
		return card.location === "player" && card.subZone === "hand" && card.seats.has(targetSeat);
	}
	function stageObserverPile(event, room) {
		const move = event.protocol;
		const context = jieLiState.read(room)?.context;
		const count = getCount(event);
		const actorSeat = move.ToID;
		if (!context || context.actorSeat !== actorSeat || context.pileCount !== count || !(count > 0)) return failObserverInference(event, room);
		jieLiState.ensure(room, () => ({})).observerBatch = {
			actorSeat,
			targetSeat: context.targetSeat,
			pileCount: count,
			exchangeCount: 0,
			targetHandCards: [],
			phase: "pile-staged"
		};
		return noOp(event);
	}
	function stageObserverTargetHand(event, room) {
		const move = event.protocol;
		const batch = jieLiState.read(room)?.observerBatch;
		const count = getCount(event);
		if (!batch || batch.phase !== "pile-staged" || move.ToID !== batch.actorSeat || move.FromID !== batch.targetSeat || !(count > 0) || count > batch.pileCount) return failObserverInference(event, room);
		batch.exchangeCount = count;
		batch.targetHandCards = collectObserverTargetHandCards(room, batch.targetSeat);
		batch.phase = "hand-staged";
		return noOp(event);
	}
	function returnObserverCardsToPile(event, room) {
		const move = event.protocol;
		const batch = jieLiState.read(room)?.observerBatch;
		if (!batch || batch.phase !== "hand-staged" || move.FromID !== batch.actorSeat || move.ToID !== 255 || getCount(event) !== batch.pileCount) return failObserverInference(event, room);
		batch.phase = "pile-returned";
		return noOp(event);
	}
	function returnObserverCardsToTargetHand(event, room) {
		const move = event.protocol;
		const batch = jieLiState.read(room)?.observerBatch;
		if (!batch || batch.phase !== "pile-returned" || move.FromID !== batch.actorSeat || move.ToID !== batch.targetSeat || getCount(event) !== batch.exchangeCount) return failObserverInference(event, room);
		const pileCandidate = createPublicCandidate("pile", POSITION_TOP, batch.pileCount);
		let changed = false;
		batch.targetHandCards.forEach((card) => {
			if (!hasTargetHandBranch(card, batch.targetSeat)) return;
			changed = card.addPublicCandidate(pileCandidate) || changed;
		});
		clearJieLiState(room);
		return changed ? resolveOnlyMove(event) : noOp(event);
	}
	function failTargetInference(event, room, informationMode) {
		clearJieLiState(room);
		return informationMode === "full" ? event : noOp(event);
	}
	function getKnownPileIdentityIDs(cards) {
		return cards.filter((card) => card.id > 0 && card.isKnown === true).map((card) => card.id);
	}
	function stagePileToExchange(event, room, informationMode) {
		const move = event.protocol;
		const context = jieLiState.read(room)?.context;
		const count = getCount(event);
		const pileProtocolCardIDs = getPositiveIDs(event.cardIDs);
		const actorSeat = move.ToID;
		const physicalPileSlots = room.getZone("pile").cards.slice(-count);
		if (!context || context.actorSeat !== actorSeat || context.targetSeat !== room.mySeatID || context.pileCount !== count || !(count > 0) || pileProtocolCardIDs.length !== count || physicalPileSlots.length !== count) return failTargetInference(event, room, informationMode);
		let pileSlots = physicalPileSlots;
		if (informationMode === "full") {
			const existingCards = getEventSourceCards(event, room);
			if (existingCards.length === count && existingCards.every((card, index) => card.id === pileProtocolCardIDs[index])) pileSlots = existingCards;
			else {
				const probedCards = pileProtocolCardIDs.map((cardID, index) => room.probeMaterialize(cardID, physicalPileSlots[index]));
				if (probedCards.some((card) => !card) || new Set(probedCards).size !== probedCards.length) return failTargetInference(event, room, informationMode);
				pileSlots = pileProtocolCardIDs.map((cardID, index) => room.materialize(cardID, physicalPileSlots[index])).filter((card) => Boolean(card));
				if (pileSlots.length !== count) return failTargetInference(event, room, informationMode);
			}
		}
		jieLiState.ensure(room, () => ({})).batch = {
			actorSeat,
			targetSeat: context.targetSeat,
			informationMode,
			pileProtocolCardIDs,
			pileSlots,
			handCards: [],
			selection: null,
			returnedToPile: false
		};
		if (informationMode === "full") return event;
		return patchEvent(event, {
			cardIDs: [],
			options: {
				sourceCards: pileSlots,
				pileIdentityCardIDs: getKnownPileIdentityIDs(pileSlots)
			}
		});
	}
	function stageTargetHandToExchange(event, room, informationMode) {
		const move = event.protocol;
		const batch = getBatch(room);
		const count = getCount(event);
		const cardIDs = getPositiveIDs(event.cardIDs);
		const actorSeat = move.ToID;
		const targetSeat = move.FromID;
		const handCards = getEventSourceCards(event, room);
		if (!batch || batch.informationMode !== informationMode || actorSeat !== batch.actorSeat || targetSeat !== batch.targetSeat || targetSeat !== room.mySeatID || !(count > 0) || cardIDs.length !== count || handCards.length !== count) return failTargetInference(event, room, informationMode);
		batch.handCards = handCards;
		return event;
	}
	function buildFinalPileOrder(batch) {
		const selection = batch.selection;
		if (!selection) return null;
		const replacementByPileSlot = new Map(selection.pileToHandSlots.map((pileSlot, index) => [pileSlot, selection.handToPileCards[index]]));
		return batch.pileSlots.map((card) => replacementByPileSlot.get(card) ?? card);
	}
	function returnTargetViewCardsToPile(event, room, informationMode) {
		const move = event.protocol;
		const batch = getBatch(room);
		if (!batch || batch.informationMode !== informationMode || move.FromID !== batch.actorSeat) return failTargetInference(event, room, informationMode);
		if (informationMode === "full" && getPositiveIDs(event.cardIDs).length > 0) {
			clearJieLiState(room);
			return event;
		}
		const pileSlots = batch.pileSlots.filter((card) => card.location === "exchange");
		const handCards = batch.handCards.filter((card) => card.location === "exchange");
		const finalPileCards = buildFinalPileOrder(batch);
		if (getCount(event) !== batch.pileSlots.length || pileSlots.length !== batch.pileSlots.length || handCards.length !== batch.handCards.length || getMovePosition(event.to) !== 65280 || !finalPileCards || finalPileCards.some((card) => card.location !== "exchange")) return failTargetInference(event, room, informationMode);
		batch.returnedToPile = true;
		return patchEvent(event, {
			...informationMode === "limited" ? { cardIDs: [] } : {},
			options: {
				sourceCards: finalPileCards,
				pileIdentityCardIDs: getKnownPileIdentityIDs(finalPileCards)
			}
		});
	}
	function returnCardsToTargetHand(event, room, informationMode) {
		const move = event.protocol;
		const batch = getBatch(room);
		const selection = batch?.selection;
		if (!batch || !selection || batch.informationMode !== informationMode || !batch.returnedToPile || move.FromID !== batch.actorSeat || move.ToID !== batch.targetSeat) return failTargetInference(event, room, informationMode);
		const cardIDs = getPositiveIDs(event.cardIDs);
		const pileSlotByResultID = new Map(selection.pileToHandCardIDs.map((cardID, index) => [cardID, selection.pileToHandSlots[index]]));
		const handResultSlots = cardIDs.map((cardID) => pileSlotByResultID.get(cardID)).filter((card) => Boolean(card));
		clearJieLiState(room);
		if (cardIDs.length !== getCount(event) || handResultSlots.length !== selection.pileToHandSlots.length || handResultSlots.length !== cardIDs.length || handResultSlots.some((card) => card.location !== "exchange")) return informationMode === "full" ? event : noOp(event);
		return patchEvent(event, {
			from: event.from.type === "public" ? {
				...event.from,
				position: POSITION_TOP
			} : event.from,
			options: { sourceCards: handResultSlots }
		});
	}
	function decorateJieLi(event, room) {
		const move = event.protocol;
		if (move.SpellID !== 3483) return event;
		const moveType = event.moveType;
		const fromZone = move.FromZone;
		const toZone = move.ToZone;
		const viewMode = resolveViewMode(room, fromZone === 1 || fromZone === 5 ? move.ToID : move.FromID);
		if (moveType === MOVE_TYPE.SHOW) return viewMode === "target-limited" || viewMode === "observer-limited" || viewMode === "skip" ? noOp(event) : event;
		if (moveType !== MOVE_TYPE.EXCHANGE) return event;
		const isFinalReturn = fromZone === 10 && toZone === 5;
		if (viewMode === "default") {
			if (isFinalReturn) clearJieLiState(room);
			return event;
		}
		if (viewMode === "skip") {
			if (isFinalReturn) clearJieLiState(room);
			return noOp(event);
		}
		if (viewMode === "observer-limited") {
			if (fromZone === 1 && toZone === 10) return stageObserverPile(event, room);
			if (fromZone === 5 && toZone === 10) return stageObserverTargetHand(event, room);
			if (fromZone === 10 && toZone === 1) return returnObserverCardsToPile(event, room);
			if (fromZone === 10 && toZone === 5) return returnObserverCardsToTargetHand(event, room);
			return noOp(event);
		}
		const informationMode = viewMode === "target-full" ? "full" : "limited";
		if (fromZone === 1 && toZone === 10) return stagePileToExchange(event, room, informationMode);
		if (fromZone === 5 && toZone === 10) return stageTargetHandToExchange(event, room, informationMode);
		if (fromZone === 10 && toZone === 1) return returnTargetViewCardsToPile(event, room, informationMode);
		if (fromZone === 10 && toZone === 5) return returnCardsToTargetHand(event, room, informationMode);
		return noOp(event);
	}
	var jieLiPlugin = {
		id: "jieLi",
		spellIDs: [JIE_LI_SPELL_ID],
		excludesGenericHandExchange: true,
		decorateMove: decorateJieLi,
		onProtocolEvent(event, room) {
			const msg = event.message;
			if (!("SpellID" in msg) || msg.SpellID !== 3483) return;
			if (event.type === "targetNotice") {
				const noticeMsg = event.message;
				if (noticeMsg.targetSeatID !== void 0 && noticeMsg.Param == 1 && noticeMsg.Params && noticeMsg.Params.length > 0) {
					const notice = parseJieLiNotice(noticeMsg);
					if (!notice) {
						clearJieLiState(room);
						return;
					}
					recordJieLiContext(room, {
						actorSeat: notice.actorSeat,
						targetSeat: notice.targetSeat,
						pileCount: notice.pileCount,
						hasFullInformation: notice.hasFullInformation
					});
					if (!notice.pileCardIDs) return;
					const intents = [{
						type: "reveal",
						target: PILE_TOP_REVEAL_TARGET,
						cardIDs: notice.pileCardIDs
					}];
					if (notice.handCardIDs && notice.handCardIDs.length > 0 && notice.targetSeat !== 255) intents.push({
						type: "reveal",
						target: {
							type: "player",
							seatID: notice.targetSeat,
							inferFullHand: true
						},
						cardIDs: notice.handCardIDs
					});
					return intents;
				}
				return;
			}
			if (event.type === "choice") handleJieLiChoice(room, event.message);
		}
	};
	function defineStoredCardsPlugin({ id, spellIDs, prepare, record }) {
		return {
			id,
			spellIDs,
			beforeNormalizeMove: (patched, raw, room) => prepare(patched, room),
			onProtocolEvent(event, room) {
				if (event.type === "useSpell" && spellIDs.includes(event.message.SpellID)) record(room, event.message);
			},
			onDeckInitialized: (room) => spellIDs.forEach((spellID) => room.deleteSkillState(spellID))
		};
	}
	function recordSharedCardIDs(room, msg) {
		if (room.mySeatID === void 0 || msg.SeatID === room.mySeatID) return;
		if (msg.dest_Count === 1 && msg.DestSeatIDs?.[0] === room.mySeatID) return;
		if (msg.CardIDs && msg.CardIDs.length === msg.card_count) room.setSkillState(msg.SpellID, [...msg.CardIDs]);
	}
	var qianFuPlugin = defineStoredCardsPlugin({
		id: "qianFu",
		spellIDs: [3750],
		prepare: handleQianFu,
		record: recordQianFu
	});
	function recordQianFu(room, msg) {
		if (msg.EffectIndex === 2 && !msg.DestSeatIDs?.length) room.setSkillState(msg.SpellID, [...msg.CardIDs ?? []]);
	}
	function handleQianFu(patched, room) {
		const spellCards = room.readSkillState(patched.SpellID);
		if (patched.FromZone == 2 && patched.ToZone == 1 && patched.MoveType == 15 && patched.CardCount == spellCards?.length && patched.CardIDs.filter((id) => id > 0).length == 0) {
			patched.CardIDs = [...spellCards];
			room.deleteSkillState(patched.SpellID);
		}
	}
	var qingYiLianJuPlugin = defineStoredCardsPlugin({
		id: "qingYiLianJu",
		spellIDs: [3157, 3511],
		prepare: handleQingYiLianJu,
		record: recordSharedCardIDs
	});
	function handleQingYiLianJu(patched, room) {
		const spellCards = room.readSkillState(patched.SpellID);
		if (patched.FromZone == 2 && patched.ToZone == 5 && patched.CardCount == spellCards?.length && patched.CardIDs.filter((id) => id > 0).length == 0) {
			spellCards.forEach((id, i) => {
				patched.CardIDs[i] = id;
			});
			room.deleteSkillState(patched.SpellID);
		}
	}
	var QUAN_BIAN_SPELL_ID = 7011;
	function isQuanBianView(move) {
		return move.SpellID === 7011 && move.MoveType === MOVE_TYPE.SHOW && move.FromZone === 1 && move.ToZone === 1 && move.FromID === 255 && move.ToID === 255 && move.FromPosition === 65280 && move.ToPosition === 65280;
	}
	function getQuanBianSelection(room, seatID) {
		const view = room.readSkillState(QUAN_BIAN_SPELL_ID);
		if (view && (view.seatID === void 0 || view.seatID === seatID)) return { topCount: view.topCount };
		return { topCount: room.getZone("pile").cards.length };
	}
	var quanBianPlugin = {
		id: "quanBian",
		priority: -10,
		sameZoneShowMode: (move) => move.SpellID === 7011 && move.MoveType === MOVE_TYPE.GENERAL_MOVE ? "ignore" : void 0,
		pileSelectionRule: (room, seatID, spellID) => spellID === 7011 ? getQuanBianSelection(room, seatID) : void 0,
		decorateMove(event, room) {
			const move = event.protocol;
			if (move.SpellID === 7011 && move.MoveType === MOVE_TYPE.GAIN && event.from.type === "public" && event.from.zone === "pile" && event.to.type === "player" && event.to.subZone === "hand") return patchEvent(event, { options: {
				pileSelection: getQuanBianSelection(room, event.to.seatID),
				consumeAnonymousTopRange: move.FromPosition !== POSITION_RANDOM
			} });
			if (!isQuanBianView(move)) return;
			room.setSkillState(QUAN_BIAN_SPELL_ID, {
				topCount: move.CardCount,
				seatID: move.SrcSeatID === 255 ? void 0 : move.SrcSeatID
			});
		},
		afterMoveCommitted({ protocol: move }, room) {
			if (!isQuanBianView(move)) room.deleteSkillState(QUAN_BIAN_SPELL_ID);
		},
		onDeckInitialized: (room) => room.deleteSkillState(QUAN_BIAN_SPELL_ID)
	};
	var shengMoPlugin = defineStoredCardsPlugin({
		id: "shengMo",
		spellIDs: [3434],
		prepare: handleShengMo,
		record: recordShengMo
	});
	function recordShengMo(room, msg) {
		if (room.mySeatID === void 0 || msg.SeatID === room.mySeatID) return;
		room.setSkillState(msg.SpellID, [...msg.CardIDs ?? []]);
	}
	function handleShengMo(patched, room) {
		const spellCards = room.readSkillState(patched.SpellID);
		if (patched.FromZone == 2 && patched.ToZone == 5 && patched.MoveType == 15 && patched.CardCount == spellCards?.length && patched.CardIDs.filter((id) => id > 0).length == 0) {
			patched.CardIDs = [...spellCards];
			room.deleteSkillState(patched.SpellID);
		}
	}
	var simpleSkillPlugins = Object.freeze([
		{
			id: "jiYuSelection",
			spellIDs: [7178],
			pileSelectionRule: () => "random"
		},
		{
			id: "biZhuanPosition",
			spellIDs: [795],
			positionRule: (event) => event.FromZone === 1 && event.FromPosition === 65282 && event.ToZone === 4 && event.MoveType === 8 && event.CardCount === 1 ? { FromPosition: POSITION_TOP } : void 0
		},
		{
			id: "jiJiePosition",
			spellIDs: [3101],
			positionRule: (event) => event.FromZone === 1 && event.FromPosition === 65282 && event.ToZone === 5 && event.CardCount === 1 ? { FromPosition: 0 } : void 0
		},
		{
			id: "hunTianYiPosition",
			spellIDs: [3694],
			positionRule: (event) => event.FromZone === 0 && event.ToZone === 1 && event.ToPosition === 65281 && event.MoveType === 19 ? { ToPosition: POSITION_RANDOM } : void 0
		},
		{
			id: "zhiTianProtocols",
			spellIDs: [3744],
			sameZoneShowMode: (event) => event.MoveType === 21 ? "ignore" : void 0,
			onProtocolEvent(event) {
				if (event.type !== "choice" || event.message.SpellID !== 3744) return;
				if (event.message.Type !== 73 && Array.isArray(event.message.Datas)) return {
					type: "revealInZone",
					protocolZone: {
						id: 255,
						zone: 1
					},
					cardIDs: event.message.Datas
				};
			}
		}
	]);
	var SI_QI_SPELL_ID = 3543;
	function decorateSiQi(event, room) {
		const move = event.protocol;
		if (move.FromZone !== 2 || move.ToZone !== 1 || move.MoveType !== 15 || move.FromPosition !== 65282 || hasPositiveID(event.cardIDs)) return event;
		const cardCount = getCount(event);
		const sourceCards = getSourceZoneCards(event, room);
		const selectedCards = [];
		for (let index = sourceCards.length - 1; index >= 0 && selectedCards.length < cardCount; index--) {
			const card = sourceCards[index];
			if (card.color === 1 || card.color === 2) selectedCards.push(card);
		}
		if (selectedCards.length === 0) return event;
		return patchEvent(event, { options: {
			sourceCards: selectedCards,
			combinationID: nextGroupID(room, SI_QI_SPELL_ID, "siqi_candidate")
		} });
	}
	var siQiPlugin = {
		id: "siQi",
		spellIDs: [SI_QI_SPELL_ID],
		decorateMove: decorateSiQi
	};
	function isPublicZoneName(value) {
		return value === "outside" || value === "pile" || value === "discard" || value === "process" || value === "exchange" || value === "exile";
	}
	function isSubZone(value) {
		return value === "hand" || value === "equip" || value === "judge" || value === "mark";
	}
	function normalizeCandidateSpellID(spellID) {
		if (spellID === null || spellID === void 0 || spellID === "") return null;
		const value = Number(spellID);
		return Number.isNaN(value) ? null : value;
	}
	function normalizeSubZoneCandidate(candidate = {}) {
		const seatID = Number(candidate.seatID);
		const subZone = candidate.subZone ?? "hand";
		if (Number.isNaN(seatID) || !subZone) return null;
		return {
			seatID,
			subZone,
			spellID: normalizeCandidateSpellID(candidate.spellID)
		};
	}
	function getSubZoneName(subZone) {
		if (subZone === "equip") return "装备";
		if (subZone === "judge") return "判定区";
		if (subZone === "mark") return "标记";
		return "手牌";
	}
	var frozenLocationCandidateKeys = new WeakMap();
	function isPlayerLocationCandidate(candidate) {
		return candidate?.type === "player";
	}
	function isPublicLocationCandidate(candidate) {
		return candidate?.type === "public";
	}
	function isContainerLocationCandidate(candidate) {
		return candidate?.type === "container";
	}
	function normalizeLocationCandidate(candidate = {}) {
		if (!candidate) return null;
		const type = candidate.type ?? (candidate.seatID !== void 0 ? "player" : "public");
		if (type === "popup") {
			const spaceID = normalizeCandidateSpellID(candidate.spaceID);
			return spaceID === null ? null : {
				type,
				spaceID
			};
		}
		if (type === "player") {
			const normalized = normalizeSubZoneCandidate(candidate);
			if (!normalized) return null;
			return {
				type: "player",
				seatID: normalized.seatID,
				subZone: normalized.subZone,
				spellID: normalized.spellID
			};
		}
		if (type === "public") {
			const zone = candidate.zone;
			if (!zone) return null;
			const count = Number(candidate.count);
			return {
				type: "public",
				zone,
				position: candidate.position ?? "any",
				count: Number.isFinite(count) && count > 0 ? count : null,
				label: candidate.label ?? null
			};
		}
		if (type === "container") {
			const cardID = Number(candidate.cardID ?? candidate.containerCardID);
			const containerType = candidate.containerType ?? "equipment";
			if (!Number.isFinite(cardID) || cardID <= 0 || containerType !== "equipment") return null;
			return {
				type: "container",
				containerType,
				cardID,
				spellID: normalizeCandidateSpellID(candidate.spellID)
			};
		}
		if (type === "outside") {
			const zone = candidate.zone ?? "outside";
			const batchID = candidate.batchID == null ? "" : String(candidate.batchID);
			if (batchID && zone !== "exchange") return null;
			return batchID ? {
				type: "outside",
				zone,
				batchID
			} : {
				type: "outside",
				zone
			};
		}
		return null;
	}
	function createLocationCandidateKey(candidate = {}) {
		const cached = candidate ? frozenLocationCandidateKeys.get(candidate) : void 0;
		if (cached !== void 0) return cached;
		const normalized = normalizeLocationCandidate(candidate);
		if (!normalized) return "";
		const key = formatLocationCandidateKey(normalized);
		if (candidate && Object.isFrozen(candidate)) frozenLocationCandidateKeys.set(candidate, key);
		return key;
	}
	function formatLocationCandidateKey(normalized) {
		if (normalized.type === "popup") return `popup:${normalized.spaceID}`;
		if (normalized.type === "player") return [
			"player",
			normalized.seatID,
			normalized.subZone,
			normalized.spellID === null ? "none" : normalized.spellID
		].join(":");
		if (normalized.type === "public") return [
			"public",
			normalized.zone,
			normalized.position ?? "any",
			normalized.count === null ? "any" : normalized.count
		].join(":");
		if (normalized.type === "container") return [
			"container",
			normalized.containerType,
			normalized.cardID,
			normalized.spellID === null ? "none" : normalized.spellID
		].join(":");
		if (normalized.type === "outside") {
			const baseKey = ["outside", normalized.zone ?? "outside"];
			if (normalized.batchID) baseKey.push(normalized.batchID);
			return baseKey.join(":");
		}
		return "";
	}
	function parseLocationCandidateKey(key) {
		const parts = String(key).split(":");
		const type = parts[0];
		if (type === "popup") return normalizeLocationCandidate({
			type,
			spaceID: Number(parts[1])
		});
		if (type === "player") {
			if (!isSubZone(parts[2])) return null;
			return normalizeLocationCandidate({
				type,
				seatID: Number(parts[1]),
				subZone: parts[2],
				spellID: parts[3] === "none" ? null : Number(parts[3])
			});
		}
		if (type === "public") {
			if (!isPublicZoneName(parts[1])) return null;
			const position = parts[2] === "any" ? null : parts[2] === "top" || parts[2] === "bottom" || parts[2] === "random" ? parts[2] : Number(parts[2]);
			return normalizeLocationCandidate({
				type,
				zone: parts[1],
				position,
				count: parts[3] === "any" ? null : Number(parts[3])
			});
		}
		if (type === "container") return normalizeLocationCandidate({
			type,
			containerType: parts[1],
			cardID: Number(parts[2]),
			spellID: parts[3] === "none" ? null : Number(parts[3])
		});
		if (type === "outside") {
			if (!isPublicZoneName(parts[1])) return null;
			return normalizeLocationCandidate({
				type,
				zone: parts[1],
				batchID: parts.length > 2 ? parts.slice(2).join(":") : null
			});
		}
		return null;
	}
	function projectSeatsFromLocationCandidates(candidates = []) {
		const seats = new Set();
		candidates.forEach((candidate) => {
			if (candidate.type === "player") seats.add(candidate.seatID);
		});
		return seats;
	}
	function getPlayerLocationCandidates(candidates = []) {
		return candidates.filter(isPlayerLocationCandidate);
	}
	function getPublicLocationCandidates(candidates = []) {
		return candidates.filter(isPublicLocationCandidate);
	}
	function getContainerLocationCandidates(candidates = []) {
		return candidates.filter(isContainerLocationCandidate);
	}
	function fromSubZoneCandidate(candidate = {}) {
		return normalizeLocationCandidate({
			...candidate,
			type: "player"
		});
	}
	function fromPublicCandidate(candidate = {}) {
		return normalizeLocationCandidate({
			...candidate,
			type: "public"
		});
	}
	function toPublicCandidate(candidate = {}, getLabel = null) {
		const normalized = normalizeLocationCandidate(candidate);
		if (normalized?.type !== "public") return null;
		const label = normalized.label ?? (typeof getLabel === "function" ? getLabel(normalized.zone, normalized.position, normalized.count) ?? null : null);
		return {
			zone: normalized.zone,
			position: normalized.position,
			count: normalized.count,
			label
		};
	}
	var TIAN_HOU_SPELL_ID = 3903;
	var TIAN_HOU_STATE_KEY = "tianHouExchange";
	var TIAN_HOU_VIEW_COUNT = 3;
	var tianHouState = defineSkillState(TIAN_HOU_STATE_KEY, (room, state) => {
		if (state.batch) clearExchangeBatches(room, [state.batch.pileBatchKey, state.batch.handBatchKey]);
	});
	function clearBatch(room, cleanupTemporaryCandidates = false) {
		const batch = tianHouState.read(room)?.batch;
		tianHouState.clear(room);
		if (cleanupTemporaryCandidates && batch && batch.phase !== "awaiting-reveal") batch.knownHandCards.forEach((card) => {
			card.removePublicCandidates((candidate) => candidate?.zone === "exchange");
		});
	}
	function isOtherView(room, actorSeat) {
		return room.mySeatID === void 0 || room.mySeatID !== actorSeat;
	}
	function getActorHandCards(room, actorSeat) {
		return room.refreshPlayerSnapshot().filter((card) => card.location === "player" && card.subZone === "hand" && card.seats.size === 1 && card.seats.has(actorSeat) && !card.hasLocationCandidates());
	}
	function createKnownOutConstraint(room, batch, cards, knownOut, label) {
		if (cards.length === 0) return null;
		const handCandidate = {
			type: "player",
			seatID: batch.actorSeat,
			subZone: "hand",
			spellID: null
		};
		const pileCandidate = {
			type: "public",
			...createPublicCandidate("pile", POSITION_TOP, batch.count)
		};
		const groupID = `tianhou_${label}_${++room.constraintGroupSeq}`;
		room.createConstraintGroup({
			id: groupID,
			cards,
			expectedSlotsByLocation: new Map([[createLocationCandidateKey(handCandidate), {
				min: cards.length - knownOut.max,
				max: cards.length - knownOut.min
			}], [createLocationCandidateKey(pileCandidate), knownOut]]),
			known: true,
			sourceEvent: {
				type: `tianHou:${label}`,
				raw: {
					actorSeat: batch.actorSeat,
					count: batch.count,
					knownOut
				}
			}
		});
		return groupID;
	}
	function decoratePileStage(event, room, actorSeat) {
		const count = getCount(event);
		if (!(count > 0) || count > TIAN_HOU_VIEW_COUNT || !isOtherView(room, actorSeat)) return event;
		const selectedPileCards = room.getZone("pile").cards.slice(-count).reverse();
		if (selectedPileCards.length !== count) return event;
		clearBatch(room, true);
		const pileBatchKey = `${TIAN_HOU_SPELL_ID}:pile:${actorSeat}`;
		const handBatchKey = `${TIAN_HOU_SPELL_ID}:seat:${actorSeat}`;
		room.publicZones.getExchangeBatch(pileBatchKey).stage(selectedPileCards);
		tianHouState.ensure(room, () => ({ batch: null })).batch = {
			actorSeat,
			count,
			pileBatchKey,
			handBatchKey,
			knownHandCards: [],
			minKnownOut: 0,
			maxKnownOut: 0,
			phase: "pile-staged"
		};
		return patchEvent(event, { options: { sourceCards: selectedPileCards } });
	}
	function decorateHandStage(event, room, actorSeat) {
		const batch = tianHouState.read(room)?.batch;
		const count = getCount(event);
		if (!batch || batch.phase !== "pile-staged" || batch.actorSeat !== actorSeat || batch.count !== count) {
			clearBatch(room, true);
			return event;
		}
		const player = room.getPlayer(actorSeat);
		const handCards = getActorHandCards(room, actorSeat);
		const knownHandCards = handCards.filter((card) => card.isKnown === true);
		const hiddenHandCards = handCards.filter((card) => card.isKnown !== true);
		const fallbackCards = room.createExternalCards([], Math.max(0, count - hiddenHandCards.length));
		const outgoingCards = [...hiddenHandCards.slice(0, count), ...fallbackCards].slice(0, count);
		const handCount = player?.hasObservedHandCount === true ? player.observedHandCount : handCards.length;
		const hiddenCapacity = Math.max(0, handCount - knownHandCards.length);
		const exchangeCandidate = createPublicCandidate("exchange", POSITION_RANDOM, count);
		knownHandCards.forEach((card) => card.addPublicCandidate(exchangeCandidate));
		room.publicZones.getExchangeBatch(batch.handBatchKey).stage(outgoingCards);
		batch.knownHandCards = knownHandCards;
		batch.maxKnownOut = Math.min(count, knownHandCards.length);
		batch.minKnownOut = player?.hasObservedHandCount === true ? Math.min(Math.max(0, count - hiddenCapacity), batch.maxKnownOut) : 0;
		batch.phase = "hand-staged";
		return patchEvent(event, { options: { sourceCards: outgoingCards } });
	}
	function decorateExchangeReorder(event, room, actorSeat) {
		const batch = tianHouState.read(room)?.batch;
		if (!batch || batch.phase !== "hand-staged" || batch.actorSeat !== actorSeat || batch.count !== getCount(event)) return event;
		return patchEvent(event, { type: "noop" });
	}
	function decorateReturnToHand(event, room, actorSeat) {
		const batch = tianHouState.read(room)?.batch;
		if (!batch || batch.phase !== "hand-staged" || batch.actorSeat !== actorSeat || batch.count !== getCount(event)) return event;
		const selectedPileCards = room.publicZones.getExchangeBatch(batch.pileBatchKey).cards;
		if (selectedPileCards.length !== batch.count) {
			clearBatch(room, true);
			return event;
		}
		const { knownIDs, unknownCards } = splitExchangeCards(selectedPileCards);
		batch.phase = "hand-returned";
		return patchEvent(event, {
			cardIDs: knownIDs,
			options: { sourceCards: unknownCards }
		});
	}
	function decorateReturnToPile(event, room, actorSeat) {
		const batch = tianHouState.read(room)?.batch;
		if (!batch || batch.phase !== "hand-returned" || batch.actorSeat !== actorSeat || batch.count !== getCount(event)) return event;
		const outgoingCards = room.publicZones.getExchangeBatch(batch.handBatchKey).cards;
		if (outgoingCards.length !== batch.count) {
			clearBatch(room, true);
			return event;
		}
		const pileCandidate = createPublicCandidate("pile", POSITION_TOP, batch.count);
		batch.knownHandCards.forEach((card) => {
			card.removePublicCandidates((candidate) => candidate?.zone === "exchange");
			card.addPublicCandidate(pileCandidate);
		});
		createKnownOutConstraint(room, batch, batch.knownHandCards, {
			min: batch.minKnownOut,
			max: batch.maxKnownOut
		}, "exchange");
		batch.phase = "awaiting-reveal";
		return patchEvent(event, {
			cardIDs: [],
			options: { sourceCards: outgoingCards }
		});
	}
	function isKnownExactPileTopThree(room, cardID) {
		const card = room.cardIndex.get(cardID);
		if (!card || card.isKnown !== true || card.hasLocationCandidates()) return false;
		return room.getPublicEndpointCards("pile", TIAN_HOU_VIEW_COUNT, POSITION_TOP).includes(card);
	}
	function decorateFinalReveal(event, room) {
		const cardID = event.cardIDs[0];
		if (!(cardID > 0)) return event;
		const state = tianHouState.read(room);
		const batch = state?.batch?.phase === "awaiting-reveal" ? state.batch : null;
		if (!batch && isKnownExactPileTopThree(room, cardID)) return event;
		const candidateCount = (batch?.knownHandCards.find((card) => card.id === cardID) ?? null) && batch ? batch.count : TIAN_HOU_VIEW_COUNT;
		clearBatch(room);
		return patchEvent(event, {
			type: "revealPublicCandidate",
			options: { publicCandidateReveal: {
				zone: "pile",
				position: POSITION_TOP,
				count: candidateCount
			} }
		});
	}
	function decorateTianHou(event, room) {
		const move = event.protocol;
		if (move.SpellID !== 3903) return event;
		if (isPileSingleCardShow(move)) return decorateFinalReveal(event, room);
		if (event.moveType !== MOVE_TYPE.EXCHANGE) return event;
		if (hasPositiveID(event.cardIDs ?? [])) return event;
		const fromZone = move.FromZone;
		const toZone = move.ToZone;
		if (fromZone === 1 && toZone === 10) return decoratePileStage(event, room, move.ToID);
		if (fromZone === 5 && toZone === 10) return decorateHandStage(event, room, move.FromID);
		if (fromZone === 10 && toZone === 10) return decorateExchangeReorder(event, room, move.FromID);
		if (fromZone === 10 && toZone === 5) return decorateReturnToHand(event, room, move.ToID);
		if (fromZone === 10 && toZone === 1) return decorateReturnToPile(event, room, move.FromID);
		return event;
	}
	var tianHouPlugin = {
		id: "tianHou",
		spellIDs: [TIAN_HOU_SPELL_ID],
		excludesGenericHandExchange: true,
		sameZoneShowMode: (event) => isPileSingleCardShow(event) ? "plugin" : void 0,
		decorateMove: decorateTianHou,
		onProtocolEvent(event) {
			if (event.type !== "targetNotice" || event.message.SpellID !== 3903) return;
			const { Param, Params, targetSeatID, Type } = event.message;
			if (targetSeatID !== 255 || Param !== 0 || !Params) return;
			if (Type === 28 && Params.length > 2) {
				const pileCount = Number(Params[0]) || 0;
				const pileCardIDs = Params.slice(2, 2 + pileCount);
				if (pileCount > 0 && pileCardIDs.length === pileCount) return {
					type: "reveal",
					target: PILE_TOP_REVEAL_TARGET,
					cardIDs: pileCardIDs
				};
				return;
			}
			if (Type === 29 && Params.length === 4) return {
				type: "reveal",
				target: PILE_TOP_REVEAL_TARGET,
				cardIDs: Params.slice(1)
			};
		}
	};
	var WEN_GUA_SPELL_ID = 780;
	function decorateWenGuaCandidateSource(event, room) {
		const pending = room.readSkillState(WEN_GUA_SPELL_ID);
		if (pending) room.deleteSkillState(WEN_GUA_SPELL_ID);
		const move = event.protocol;
		if (move.SpellID !== WEN_GUA_SPELL_ID || move.FromZone !== 5 || event.cardCount !== 1 || hasPositiveID(event.cardIDs)) return event;
		if (move.MoveType === MOVE_TYPE.GIVE && move.ToZone === 5 && move.FromID !== move.ToID) {
			room.setSkillState(WEN_GUA_SPELL_ID, {
				fromSeat: move.FromID,
				toSeat: move.ToID,
				cardIDs: room.getPlayerHandCardIDs(move.FromID, { includeCandidates: true })
			});
			return event;
		}
		if (!pending || move.MoveType !== MOVE_TYPE.MOVE || move.ToZone !== 1 || move.FromID !== pending.toSeat || getMovePosition(event.to) !== 65280 && getMovePosition(event.to) !== 0) return event;
		return patchEvent(event, { options: { publicCandidateSource: {
			fromSeat: pending.fromSeat,
			cards: room.findCardsByIDs(pending.cardIDs)
		} } });
	}
	var wenGuaPlugin = {
		id: "wenGua",
		spellIDs: [WEN_GUA_SPELL_ID],
		decorateMove: decorateWenGuaCandidateSource
	};
	var XIA_SHU_SPELL_ID = 361;
	function handleXiaShuTargetNotice(room, msg) {
		const shownCardIDs = msg.Params.filter((id) => id > 0);
		const targetSeatID = msg.targetSeatID;
		if (!shownCardIDs.length || targetSeatID == null || targetSeatID === 255) return false;
		room.setSkillState(XIA_SHU_SPELL_ID, {
			shownCardIDs,
			targetSeatID
		});
		return true;
	}
	function handleXiaShuChoice(room, msg) {
		const choice = msg.Datas[0];
		if (choice !== 1 && choice !== 2) return false;
		const state = room.readSkillState(XIA_SHU_SPELL_ID);
		if (!state) return false;
		state.choice = choice;
		if (msg.SeatID != null && msg.SeatID !== 255) state.actorSeatID = msg.SeatID;
		return true;
	}
	function settleXiaShuAfterMove(event, room) {
		const state = room.readSkillState(XIA_SHU_SPELL_ID);
		if (!state || state.choice !== 1 && state.choice !== 2) return;
		const { from, to } = event;
		if (event.type === "showCards" || event.type === "noop" || from.type !== "player" || to.type !== "player" || from.subZone !== "hand" || to.subZone !== "hand" || event.cardCount <= 0 || from.seatID !== state.targetSeatID || to.seatID === 255 || state.actorSeatID != null && state.actorSeatID !== to.seatID) return;
		room.deleteSkillState(XIA_SHU_SPELL_ID);
		if (state.choice === 2) return {
			type: "reveal",
			target: {
				type: "player",
				seatID: state.targetSeatID,
				fromSeatID: state.targetSeatID,
				fromZone: null,
				fromSubZone: "hand",
				subZone: "hand",
				handMoveCount: 0,
				sourceEvent: {
					type: "xiaShu:hidden-choice",
					label: "下书选择暗牌，展示牌留在原目标手牌"
				}
			},
			cardIDs: state.shownCardIDs
		};
	}
	var xiaShuPlugin = {
		id: "xiaShu",
		spellIDs: [XIA_SHU_SPELL_ID],
		afterMoveCommitted: settleXiaShuAfterMove,
		onProtocolEvent(event, room) {
			const msg = event.message;
			if (!("SpellID" in msg) || msg.SpellID !== XIA_SHU_SPELL_ID) return;
			if (event.type === "targetNotice") {
				const notice = event.message;
				if (notice.Param === 0 && notice.Type === 29 && notice.Params?.length) handleXiaShuTargetNotice(room, notice);
			}
			if (event.type === "choice" && event.message.Type === 22 && event.message.data_count === 2 && event.message.Datas) handleXiaShuChoice(room, event.message);
		},
		onDeckInitialized: (room) => room.deleteSkillState(XIA_SHU_SPELL_ID)
	};
	var XING_ZUO_SPELL_ID = 3776;
	var xingZuoState = defineSkillState(XING_ZUO_SPELL_ID, (room, batch) => {
		clearExchangeBatches(room, [batch.pileBatchKey, batch.handBatchKey]);
	});
	function decorateXingZuo(event, room) {
		const move = event.protocol;
		if (move.SpellID !== XING_ZUO_SPELL_ID || move.MoveType !== MOVE_TYPE.EXCHANGE) return event;
		if (move.FromZone === 1 && move.ToZone === 10) {
			const pileCards = room.getPublicEndpointCards("pile", getCount(event), 0);
			xingZuoState.clear(room);
			const pileBatchKey = `${XING_ZUO_SPELL_ID}:pile:${move.ToID}`;
			room.publicZones.getExchangeBatch(pileBatchKey).stage(pileCards);
			xingZuoState.set(room, {
				actorSeat: move.ToID,
				pileBatchKey,
				pileCount: pileCards.length,
				handSeat: null,
				handCount: 0,
				handBatchKey: null,
				returnedToHand: false
			});
			return patchEvent(patchBatchCards(event, room, pileCards), { from: event.from.type === "public" ? {
				...event.from,
				position: 0
			} : event.from });
		}
		const batch = xingZuoState.read(room);
		if (!batch) return event;
		if (move.FromZone === 5 && move.ToZone === 10 && move.ToID === batch.actorSeat) {
			batch.handSeat = move.FromID;
			batch.handCount = getCount(event);
			batch.handBatchKey = `${XING_ZUO_SPELL_ID}:seat:${move.FromID}`;
			room.publicZones.getExchangeBatch(batch.handBatchKey).captureNextMove();
			const player = room.getPlayer(move.FromID);
			if (!hasPositiveID(event.cardIDs) && player) return patchEvent(event, { cardIDs: player.knownHandCards.map((card) => card.id) });
			return event;
		}
		if (move.FromZone !== 10 || move.FromID !== batch.actorSeat) return event;
		if (!batch.handBatchKey) return event;
		const handCards = room.publicZones.getExchangeBatch(batch.handBatchKey).cards;
		if (move.ToZone === 10 && move.ToID === batch.actorSeat) return patchEvent(event, { type: "noop" });
		if (move.ToZone === 5 && move.ToID === batch.handSeat && getCount(event) === batch.pileCount && !batch.returnedToHand) {
			batch.returnedToHand = true;
			return patchBatchCards(event, room, room.publicZones.getExchangeBatch(batch.pileBatchKey).cards);
		}
		if (move.ToZone === 1 && getCount(event) === batch.handCount && batch.returnedToHand) {
			xingZuoState.clear(room);
			const candidate = createPublicCandidate("pile", 0, batch.handCount);
			const hasCompleteOrder = getPositiveIDs(event.cardIDs).length === batch.handCount;
			return patchEvent(patchBatchCards(event, room, handCards), { options: { postMovePublicCandidates: hasCompleteOrder ? [] : handCards.filter((card) => card.isKnown === true).map((card) => ({
				card,
				candidate
			})) } });
		}
		return event;
	}
	function patchBatchCards(event, room, cards) {
		const protocolIDs = getPositiveIDs(event.cardIDs);
		const plan = planExchangeKnownCards(room, protocolIDs, cards);
		if (plan.cards.length !== protocolIDs.length || !commitExchangeKnownCards(room, plan)) {
			xingZuoState.clear(room);
			return event;
		}
		const { knownIDs, unknownCards } = splitExchangeCards(cards);
		const cardIDs = [...new Set([...protocolIDs, ...knownIDs])];
		return patchEvent(event, {
			cardIDs,
			options: {
				sourceCards: unknownCards,
				...event.to.type === "player" && event.to.subZone === "hand" ? {
					cardCount: cards.length,
					handMoveCount: getCount(event)
				} : {},
				pileIdentityCardIDs: cardIDs
			}
		});
	}
	var xingZuoPlugin = {
		id: "xingZuo",
		spellIDs: [XING_ZUO_SPELL_ID],
		excludesGenericHandExchange: true,
		decorateMove: decorateXingZuo
	};
	var YAN_XI_SPELL_ID = 7017;
	function isYanXiGain({ protocol: move, cardCount }) {
		return move.SpellID === 7017 && move.ToZone === 5 && cardCount === 1 && (move.MoveType === MOVE_TYPE.MARK_GAIN || move.MoveType === MOVE_TYPE.GAIN);
	}
	var yanXiPlugin = {
		id: "yanXi",
		decorateMove(event, room) {
			if (room.game.isGuoZhan) return;
			const move = event.protocol;
			if (move.FromZone !== 1 || !isYanXiGain(event)) return;
			const batch = room.readSkillState(YAN_XI_SPELL_ID);
			return patchEvent(event, { options: { pileSelection: { topCount: batch?.toSeatID === move.ToID ? batch.remainingPileCards : 2 } } });
		},
		afterMoveCommitted(event, room) {
			if (room.game.isGuoZhan) return;
			const move = event.protocol;
			const gain = isYanXiGain(event);
			if (gain && move.FromZone === 5 && move.FromID !== move.ToID) {
				room.setSkillState(YAN_XI_SPELL_ID, {
					toSeatID: move.ToID,
					remainingPileCards: 2
				});
				return;
			}
			const batch = room.readSkillState(YAN_XI_SPELL_ID);
			if (!batch) return;
			if (gain && move.FromZone === 1 && batch.toSeatID === move.ToID && batch.remainingPileCards === 2) {
				batch.remainingPileCards = 1;
				return;
			}
			room.deleteSkillState(YAN_XI_SPELL_ID);
		},
		onProtocolEvent(event, room) {
			if (event.type === "roleData" && event.message.DataID === 8 && event.message.Datas?.[0] === 7017) room.deleteSkillState(YAN_XI_SPELL_ID);
		},
		onDeckInitialized: (room) => room.deleteSkillState(YAN_XI_SPELL_ID)
	};
	var ZE_XING_SPELL_ID = 3854;
	var baseZeXingPlugin = defineStoredCardsPlugin({
		id: "zeXing",
		spellIDs: [ZE_XING_SPELL_ID],
		prepare: handleZeXing,
		record: recordSharedCardIDs
	});
	var zeXingPlugin = {
		...baseZeXingPlugin,
		onProtocolEvent(event, room) {
			baseZeXingPlugin.onProtocolEvent?.(event, room);
			if (event.type !== "targetNotice" || event.message.SpellID !== ZE_XING_SPELL_ID) return;
			const { Type, SeatID, targetSeatID, Params } = event.message;
			if (Type !== 29 || SeatID === void 0 || SeatID !== room.mySeatID) return;
			if (targetSeatID === void 0 || !Params?.length) return;
			return {
				type: "reveal",
				target: {
					type: "player",
					seatID: targetSeatID
				},
				cardIDs: Params
			};
		}
	};
	function handleZeXing(patched, room) {
		const spellCards = room.readSkillState(patched.SpellID);
		if (patched.FromZone == 5 && patched.ToZone == 5 && patched.CardCount == spellCards?.length && patched.CardIDs.filter((id) => id > 0).length == 0) {
			patched.CardIDs = [...spellCards];
			room.deleteSkillState(patched.SpellID);
		}
	}
	var SUIT_ORDERS = [
		[
			1,
			2,
			3,
			4
		],
		[
			1,
			2,
			4,
			3
		],
		[
			1,
			3,
			2,
			4
		],
		[
			1,
			3,
			4,
			2
		],
		[
			1,
			4,
			2,
			3
		],
		[
			1,
			4,
			3,
			2
		],
		[
			2,
			1,
			3,
			4
		],
		[
			2,
			1,
			4,
			3
		],
		[
			2,
			3,
			1,
			4
		],
		[
			2,
			3,
			4,
			1
		],
		[
			2,
			4,
			1,
			3
		],
		[
			2,
			4,
			3,
			1
		],
		[
			3,
			1,
			2,
			4
		],
		[
			3,
			1,
			4,
			2
		],
		[
			3,
			2,
			1,
			4
		],
		[
			3,
			2,
			4,
			1
		],
		[
			3,
			4,
			1,
			2
		],
		[
			3,
			4,
			2,
			1
		],
		[
			4,
			1,
			2,
			3
		],
		[
			4,
			1,
			3,
			2
		],
		[
			4,
			2,
			1,
			3
		],
		[
			4,
			2,
			3,
			1
		],
		[
			4,
			3,
			1,
			2
		],
		[
			4,
			3,
			2,
			1
		]
	];
	var TYPE_ORDERS = [
		[
			1,
			2,
			3
		],
		[
			1,
			3,
			2
		],
		[
			2,
			1,
			3
		],
		[
			2,
			3,
			1
		],
		[
			3,
			1,
			2
		],
		[
			3,
			2,
			1
		]
	];
	var zhenHuanPlugin = defineStoredCardsPlugin({
		id: "zhenHuan",
		spellIDs: [7180],
		prepare: prepareZhenHuanMove,
		record: recordZhenHuan
	});
	function recordZhenHuan(room, msg) {
		if (!msg.Params?.length) return;
		const rank = msg.Params[0];
		const field = rank <= SUIT_ORDERS.length ? "color" : "type";
		const groups = field === "color" ? SUIT_ORDERS[rank - 1] : TYPE_ORDERS[rank - SUIT_ORDERS.length - 1];
		room.setSkillState(msg.SpellID, {
			field,
			groups
		});
	}
	function prepareZhenHuanMove(patched, room) {
		if (patched.FromZone !== 2 || patched.ToZone !== 1 || patched.MoveType !== 7 || patched.ToPosition !== 65280) return;
		const order = room.readSkillState(patched.SpellID);
		room.deleteSkillState(patched.SpellID);
		if (!order || patched.CardIDs.some((id) => id > 0)) return;
		const discardCards = room.getPublicZone("discard").cards;
		if (discardCards.length !== patched.CardCount) return;
		const groupedIDs = order.groups.map((group) => discardCards.filter((card) => card.id > 0 && card[order.field] === group).map((card) => card.id));
		if (groupedIDs.reduce((count, ids) => count + ids.length, 0) !== patched.CardCount) return;
		const cardIDs = [];
		const rounds = Math.max(...groupedIDs.map((ids) => ids.length));
		for (let round = 0; round < rounds; round++) for (const ids of groupedIDs) if (round < ids.length) cardIDs.push(ids[round]);
		patched.CardIDs = cardIDs.reverse();
	}
	var ZUO_LIAN_SPELL_ID = 3488;
	function prepareZuoLianMove(patched, room) {
		if (patched.FromZone === 5 && patched.ToZone === 5 && patched.MoveType === 21) {
			const positiveIDs = patched.CardIDs.filter((id) => id > 0);
			if (positiveIDs.length === 1) {
				const state = room.ensureSkillState(ZUO_LIAN_SPELL_ID, () => ({}));
				state[patched.FromID] = positiveIDs[0];
			}
			return;
		}
		if (patched.FromZone === 5 && patched.ToZone === 10 && patched.MoveType === 11) {
			const state = room.ensureSkillState(ZUO_LIAN_SPELL_ID, () => ({}));
			const knownCardID = patched.CardIDs.find((id) => id > 0);
			const cardID = knownCardID || state[patched.FromID];
			delete state[patched.FromID];
			if (!(cardID > 0)) {
				delete state.stack;
				return;
			}
			if (!knownCardID) patched.CardIDs[0] = cardID;
			state.stack = cardID;
			return;
		}
		if (patched.FromZone === 10 && [1, 2].includes(patched.ToZone) && patched.MoveType === 11) {
			const state = room.readSkillState(ZUO_LIAN_SPELL_ID);
			const cardID = state?.stack;
			if (!patched.CardIDs.some((id) => id > 0) && cardID !== void 0 && cardID > 0) patched.CardIDs[0] = cardID;
			if (state) delete state.stack;
		}
	}
	function decorateZuoLian(event, room) {
		const move = event.protocol;
		if (hasPositiveID(event.cardIDs) || move.FromZone !== PROTOCOL_ZONE.DISCARD || move.ToZone !== PROTOCOL_ZONE.EXCHANGE || move.MoveType !== MOVE_TYPE.EXCHANGE || move.FromPosition !== 65282 || getCount(event) !== 1) return event;
		const discardCards = room.getZone("discard").cards;
		const selectedCard = findLastCardByName(discardCards, "火杀") ?? findLastCardByName(discardCards, "雷杀");
		if (!selectedCard) return event;
		return patchEvent(event, { options: {
			sourceCards: [selectedCard],
			combinationID: nextGroupID(room, ZUO_LIAN_SPELL_ID, "zuolian_discard_candidate")
		} });
	}
	function findLastCardByName(cards, name) {
		for (let index = cards.length - 1; index >= 0; index--) if (cards[index]?.name === name) return cards[index];
	}
	var SKILL_PLUGINS = [
		protocolRevealsPlugin,
		guanXuPlugin,
		tianHouPlugin,
		xingZuoPlugin,
		siQiPlugin,
		fenChaoPlugin,
		duoQiMovePlugin,
		chengLiePlugin,
		jieLiPlugin,
		wenGuaPlugin,
		{
			id: "zuoLian",
			spellIDs: [ZUO_LIAN_SPELL_ID],
			beforeNormalizeMove: (patched, raw, room) => prepareZuoLianMove(patched, room),
			decorateMove: decorateZuoLian,
			onDeckInitialized: (room) => room.deleteSkillState(ZUO_LIAN_SPELL_ID)
		},
		yanXiPlugin,
		qingYiLianJuPlugin,
		qianFuPlugin,
		zhenHuanPlugin,
		shengMoPlugin,
		zeXingPlugin,
		xiaShuPlugin,
		...simpleSkillPlugins
	];
	var DEFAULT_SKILL_PLUGINS = Object.freeze([
		guiFuPlugin,
		quanBianPlugin,
		createHandExchangePlugin(SKILL_PLUGINS),
		duoQiEntitySafetyPlugin,
		duoQiPlugin,
		...SKILL_PLUGINS
	]);
	function registerDefaultMoveEventHandlers(room) {
		DEFAULT_SKILL_PLUGINS.forEach((plugin) => room.registerSkillPlugin(plugin));
	}
	function normalizeCardIDs(cardIDs = []) {
		return typeof cardIDs === "number" ? [cardIDs] : [...cardIDs];
	}
	var RevealService = class {
		logger;
		constructor(logger) {
			this.logger = logger;
		}
		revealPublicCandidateCards(room, event) {
			const reveal = event.options.publicCandidateReveal;
			if (!reveal || !(Number(reveal.count) > 0)) return false;
			const ids = event.cardIDs.filter((id) => id > 0);
			const locationCandidate = fromPublicCandidate(createPublicCandidate(reveal.zone, reveal.position, Number(reveal.count)));
			if (ids.length === 0 || !locationCandidate) return false;
			const cards = room.revealPublicCandidates(ids, locationCandidate);
			if (this.logger.enabled !== false) this.logger.info("公共区范围揭示完成", {
				ids,
				zone: reveal.zone,
				position: locationCandidate.position,
				count: reveal.count,
				resolvedCount: cards.length
			});
			return cards.length > 0;
		}
		showTrackerCards(room, event) {
			const ids = event.cardIDs.filter((id) => id > 0);
			if (ids.length === 0) return false;
			const raw = event.raw ?? event.options.sourceEvent?.raw ?? {};
			const to = event.to;
			if (to.type === "popup") return room.moveCards(ids, {
				from: to,
				to,
				handMoveCount: 0,
				triggerSpellID: event.protocol.SpellID,
				sourceEvent: event.options.sourceEvent
			});
			if (to.type === "player" && to.seatID !== 255) return room.moveCards(ids, {
				from: to,
				to,
				triggerSpellID: event.protocol.SpellID,
				cardCount: ids.length,
				sourceEvent: event.options.sourceEvent ?? {
					type: "showCards",
					raw
				}
			});
			const zoneName = to.type === "public" ? to.zone : "outside";
			const position = getMovePosition(to);
			const sourceZoneName = event.from.type === "public" ? event.from.zone : event.from.type === "outside" ? "outside" : null;
			const materializationZone = sourceZoneName && sourceZoneName !== zoneName ? sourceZoneName : zoneName;
			const materializationPosition = event.from.type === "public" || event.from.type === "unresolved" ? event.from.position : event.protocol.FromPosition ?? position;
			const knownCards = room.identity.resolvePublicKnownCards(ids, {
				zoneName: materializationZone,
				position: materializationPosition
			}, this.logger);
			if (this.logger.enabled !== false) this.logger.info("展示明牌进入公共区", {
				ids,
				zoneName,
				position,
				resolvedCount: knownCards.length
			});
			if (sourceZoneName && sourceZoneName !== zoneName) {
				knownCards.forEach((card) => card.confirmKnown());
				return room.moveCards(ids, {
					...event.options,
					from: event.from,
					to: event.to,
					triggerSpellID: event.protocol.SpellID,
					cardCount: ids.length
				});
			}
			if (to.type === "player") {
				knownCards.forEach((card) => card.confirmKnown());
				room.resolveConstraints();
				room.applyPileIdentityReveal(ids);
				return true;
			}
			const shouldRepositionPile = zoneName === "pile" && (position === 65280 || position === 0);
			room.publicZones.placePublicRevealCards(knownCards, zoneName, {
				position,
				reposition: shouldRepositionPile,
				cardIDsTopFirst: shouldRepositionPile && position === 65280
			}, this.logger);
			room.applyPileIdentityReveal(ids);
			return true;
		}
		revealTrackerCards(room, target = {}, cardIDs = []) {
			const ids = normalizeCardIDs(cardIDs).filter((id) => id > 0);
			if (ids.length === 0) return false;
			try {
				if (this.logger.enabled !== false) this.logger.info("明牌同步输入", {
					target,
					cardIDs: ids
				});
				if (target.type === "player") {
					const seatID = Number(target.seatID);
					if (Number.isNaN(seatID) || seatID === 255) return false;
					const subZone = target.subZone ?? "hand";
					if ((target.fullHand === true || target.inferFullHand === true && subZone === "hand" && room.shouldRevealPlayerHandAsFullHand(seatID, ids.length)) && subZone === "hand") {
						const handCount = Number(target.handCount ?? ids.length);
						room.syncObservedPlayerHandCount(seatID, handCount, { resolve: false });
					}
					const to = this.playerRevealEndpoint(seatID, subZone, target.spellID ?? null);
					const sourceSeat = target.fromSeatID ?? (target.fromZone == null ? seatID : void 0);
					const from = sourceSeat !== void 0 ? this.playerRevealEndpoint(sourceSeat, target.fromSubZone ?? subZone, target.spellID ?? null) : this.publicRevealEndpoint(target.fromZone, POSITION_TOP);
					if (!room.moveCards(ids, {
						from,
						to,
						triggerSpellID: target.spellID,
						cardCount: ids.length,
						handMoveCount: target.handMoveCount,
						sourceEvent: target.sourceEvent ?? {
							type: "revealCards",
							raw: {
								target,
								cardIDs: ids
							}
						}
					})) return false;
				} else if (target.type === "popup") {
					if (!room.moveCards(ids, {
						from: {
							type: "popup",
							spaceID: target.popupSpaceID
						},
						to: {
							type: "popup",
							spaceID: target.popupSpaceID
						},
						handMoveCount: 0,
						sourceEvent: target.sourceEvent
					})) return false;
				} else if (target.type === "public") {
					const zoneName = target.zoneName ?? "pile";
					const position = target.position ?? 65280;
					const knownCards = room.identity.resolvePublicKnownCards(ids, {
						zoneName,
						position
					}, this.logger);
					room.publicZones.placePublicRevealCards(knownCards, zoneName, {
						position,
						reposition: target.reposition === true,
						cardIDsTopFirst: target.cardIDsTopFirst === true
					}, this.logger);
				} else return false;
				room.applyPileIdentityReveal(ids);
				room.notifyCardsRevealed(ids);
				return true;
			} catch (error) {
				if (this.logger.enabled !== false) this.logger.error("明牌同步失败", error, {
					target,
					cardIDs: ids
				});
				return false;
			}
		}
		revealTrackerCardsInZone(room, protocolZone, cardIDs = []) {
			const ids = normalizeCardIDs(cardIDs).filter((id) => id > 0);
			const { zone, id, spellID = null, pos } = protocolZone;
			const position = pos ?? 65280;
			const sourceEvent = {
				type: "revealCards",
				label: "protocolZone.reveal",
				raw: {
					protocolZone,
					cardIDs: ids
				}
			};
			const protocolPosition = typeof position === "number" ? position : position === "bottom" ? 0 : position === "random" ? POSITION_RANDOM : POSITION_TOP;
			const { to } = normalizeMoveEndpoints({
				CardIDs: ids,
				CardCount: ids.length,
				FromID: id,
				FromPosition: protocolPosition,
				FromZone: zone,
				FromZoneParam: spellID ?? 0,
				ToID: id,
				ToPosition: protocolPosition,
				ToZone: zone,
				ToZoneParam: spellID ?? 0,
				MoveType: MOVE_TYPE.SHOW,
				SpellID: spellID ?? id
			});
			if (to.type === "popup") return this.revealTrackerCards(room, {
				type: "popup",
				popupSpaceID: to.spaceID,
				sourceEvent
			}, ids);
			if (to.type === "player" && to.seatID !== 255) return this.revealTrackerCards(room, {
				type: "player",
				seatID: to.seatID,
				fromSeatID: to.seatID,
				fromZone: null,
				fromSubZone: to.subZone,
				subZone: to.subZone,
				spellID,
				sourceEvent
			}, ids);
			const zoneName = to.type === "outside" ? "outside" : to.type === "public" ? to.zone : "process";
			const isPile = zoneName === "pile";
			return this.revealTrackerCards(room, {
				type: "public",
				zoneName,
				position,
				reposition: isPile,
				cardIDsTopFirst: isPile && position === 65280,
				sourceEvent
			}, ids);
		}
		playerRevealEndpoint(seatID, subZone, markSpellID) {
			return subZone === "mark" ? {
				type: "player",
				seatID,
				subZone,
				markSpellID
			} : {
				type: "player",
				seatID,
				subZone
			};
		}
		publicRevealEndpoint(zone, position) {
			if (zone === "outside") return { type: "outside" };
			return {
				type: "public",
				zone,
				position
			};
		}
	};
	var PAIDUI_POSITIONS = ["top", "bottom"];
	var HIDDEN_MARK_STATE_KEY = "hiddenMarkCandidates";
	var POPUP_SPACE_STATE_KEY = "popupSpaces";
	function getPopupSpaceState(room) {
		return room.ensureSkillState(POPUP_SPACE_STATE_KEY, () => {
			return { spaces: new Map() };
		});
	}
	function isLivePopupSpaceCard(card, spaceIDs = []) {
		if (card.hasLocationCandidates()) return card.locationCandidates.some((candidate) => candidate.type === "popup" && (spaceIDs.length === 0 || spaceIDs.includes(candidate.spaceID)));
		if (card.location !== "popup") return false;
		if (spaceIDs.length === 0) return true;
		return card.popupSpaceID !== null && spaceIDs.includes(card.popupSpaceID);
	}
	function getPopupSpaceCards(room, spaceID) {
		if (spaceID === void 0) return [];
		const state = room.readSkillState(POPUP_SPACE_STATE_KEY);
		if (!state) return [];
		const liveCards = (state.spaces.get(spaceID) ?? []).filter((card) => isLivePopupSpaceCard(card, [spaceID]));
		if (liveCards.length > 0) state.spaces.set(spaceID, liveCards);
		else state.spaces.delete(spaceID);
		return liveCards;
	}
	function registerPopupSpaceCards(room, spaceID, cards) {
		if (spaceID == null || cards.length === 0) return;
		const state = getPopupSpaceState(room);
		const liveCards = cards.filter((card) => isLivePopupSpaceCard(card, [spaceID]));
		if (liveCards.length === 0) return;
		const previousCards = state.spaces.get(spaceID) ?? [];
		const mergedCards = [];
		const seenCards = new Set();
		[...previousCards, ...liveCards].forEach((card) => {
			if (seenCards.has(card) || !isLivePopupSpaceCard(card, [spaceID])) return;
			seenCards.add(card);
			mergedCards.push(card);
		});
		state.spaces.set(spaceID, mergedCards);
	}
	function takePopupSpaceCards(room, count, spaceID) {
		if (!(count > 0) || spaceID === void 0) return [];
		const state = room.readSkillState(POPUP_SPACE_STATE_KEY);
		if (!state?.spaces?.size) return [];
		const spaceCards = getPopupSpaceCards(room, spaceID);
		const selectedCards = [];
		const remainingCards = [];
		const takeWholeSpace = spaceCards.length <= count && spaceCards.every((card) => !card.hasLocationCandidates());
		spaceCards.forEach((card) => {
			if (card.hasLocationCandidates() || card.isKnown && !takeWholeSpace || selectedCards.length >= count) {
				remainingCards.push(card);
				return;
			}
			selectedCards.push(card);
		});
		if (remainingCards.length > 0) state.spaces.set(spaceID, remainingCards);
		else state.spaces.delete(spaceID);
		return selectedCards;
	}
	function removePopupSpaceCards(room, cards) {
		if (cards.length === 0) return;
		const state = room.readSkillState(POPUP_SPACE_STATE_KEY);
		if (!state?.spaces?.size) return;
		const removedCards = new Set(cards);
		state.spaces.forEach((spaceCards, spaceKey) => {
			const remainingCards = spaceCards.filter((card) => !removedCards.has(card) && isLivePopupSpaceCard(card, [spaceKey]));
			if (remainingCards.length > 0) state.spaces.set(spaceKey, remainingCards);
			else state.spaces.delete(spaceKey);
		});
	}
	function replacePopupSpaceCard(room, previous, next) {
		const state = room.readSkillState(POPUP_SPACE_STATE_KEY);
		if (!state) return;
		state.spaces.forEach((cards, spaceID) => {
			if (cards.includes(previous)) state.spaces.set(spaceID, cards.map((card) => card === previous ? next : card));
		});
	}
	function reconcilePopupSpaces(room) {
		const state = room.readSkillState(POPUP_SPACE_STATE_KEY);
		if (!state) return;
		for (const spaceID of state.spaces.keys()) getPopupSpaceCards(room, spaceID);
		if (state.spaces.size === 0) room.deleteSkillState(POPUP_SPACE_STATE_KEY);
	}
	function isAmbiguousKnownCard(card) {
		return card.isKnown === true && card.hasLocationCandidates();
	}
	var AmbiguousKnownIndex = class {
		indexedCardIDs = new WeakMap();
		cursor = null;
		constructor(room) {
			this.room = room;
			this.items = new Map();
			this.containerDependentCards = new Set();
		}
		rebuild(groups = [], options = {}) {
			const { record = true } = options;
			this.room.notifyPublicProjectionChanged();
			this.items.clear();
			this.indexedCardIDs = new WeakMap();
			this.containerDependentCards.clear();
			this.room.trackedCards.forEach((card) => {
				const item = this.buildItem(card, this.getRelatedGroups(card, groups));
				if (item) {
					this.items.set(card.id, item);
					this.indexedCardIDs.set(card, card.id);
				}
				if (this.hasContainerLocationCandidates(card)) this.containerDependentCards.add(card);
			});
			this.cursor = this.room.dirtyCardLog.cursor;
		}
		applyDirtyCardEvents(groups = []) {
			const changes = this.room.dirtyCardLog.consume(this.cursor);
			if (changes.overflowed) {
				this.rebuild(groups);
				return false;
			}
			const affectedCards = changes.cards;
			affectedCards.forEach((card) => this.applyCardChange(card, groups));
			if (this.containerDependentCards.size > 0) {
				for (const card of Array.from(this.containerDependentCards)) if (!affectedCards.has(card)) this.applyCardChange(card, groups);
			}
			this.cursor = changes.cursor;
			return true;
		}
		refreshGroupDescriptions(groups = []) {
			for (const item of this.items.values()) {
				const relatedGroups = this.getRelatedGroups(item.card, groups);
				item.groups = relatedGroups;
				const description = this.formatCardDescription(item.card, relatedGroups);
				if (description !== item.description) this.room.notifyPublicProjectionChanged();
				item.description = description;
			}
		}
		getPublicCandidateCards() {
			const changes = this.room.dirtyCardLog.consume(this.cursor);
			if (changes.overflowed) this.rebuild([...this.room.constraintGroups.values()]);
			const cards = new Set(Array.from(this.items.values(), ({ card }) => card));
			changes.cards.forEach((card) => cards.add(card));
			return [...cards].filter((card) => card.isKnown && card.locationCandidates.some((candidate) => candidate.type === "public")).sort((left, right) => this.room.getCardOrder(left) - this.room.getCardOrder(right));
		}
		getPublicFieldCandidateCards() {
			const cardsByID = new Map();
			for (const { card } of this.items.values()) if (isAmbiguousKnownCard(card) && card.id > 0) cardsByID.set(card.id, card);
			for (const card of this.room.suspendedKnownCards) if (card.id > 0 && card.isKnown) cardsByID.set(card.id, card);
			return [...cardsByID.values()];
		}
		applyCardChange(card, groups = []) {
			const previousID = this.indexedCardIDs.get(card) ?? card.id;
			const indexedItem = this.items.get(previousID);
			const previous = indexedItem?.card === card ? indexedItem : void 0;
			if (previous) this.items.delete(previousID);
			this.indexedCardIDs.delete(card);
			const item = this.buildItem(card, this.getRelatedGroups(card, groups));
			if (item) {
				this.items.set(card.id, item);
				this.indexedCardIDs.set(card, card.id);
			}
			if (previous || item) this.room.notifyPublicProjectionChanged();
			if (this.hasContainerLocationCandidates(card)) this.containerDependentCards.add(card);
			else this.containerDependentCards.delete(card);
		}
		get(cardID) {
			return this.items.get(cardID) ?? null;
		}
		describe(cardID) {
			return this.get(cardID)?.description ?? "";
		}
		formatCardDescription(card, groups) {
			const locations = [];
			if (card.hasLocationCandidates()) {
				const playerCandidates = getPlayerLocationCandidates(card.locationCandidates);
				const containerCandidates = getContainerLocationCandidates(card.locationCandidates);
				const publicCandidates = getPublicLocationCandidates(card.locationCandidates);
				card.locationCandidates.forEach((candidate) => {
					if (candidate.type === "popup") locations.push(`弹窗区${candidate.spaceID}`);
				});
				[...playerCandidates, ...containerCandidates.flatMap((candidate) => this.room.resolveEquipmentContainerLocationCandidates(candidate))].forEach((candidate) => {
					const prefix = this.room.formatSeatPrefix(candidate.seatID);
					locations.push(`${prefix}${getSubZoneName(candidate.subZone)}`);
				});
				publicCandidates.forEach((candidate) => {
					const publicCandidate = toPublicCandidate(candidate, (zone, position, count) => getPublicCandidateLabel(zone, position, count));
					if (publicCandidate?.label) locations.push(publicCandidate.label);
				});
			} else if (card.location === "player" && card.subZone !== null) {
				const zoneName = getSubZoneName(card.subZone);
				Array.from(card.seats).forEach((seatID) => {
					const prefix = this.room.formatSeatPrefix(seatID);
					locations.push(`${prefix}${zoneName}`);
				});
			}
			const sourceLabels = groups.map((group) => {
				if (typeof group.sourceEvent === "string") return group.sourceEvent;
				return group.sourceEvent?.label ?? group.sourceEvent?.type;
			}).filter(Boolean);
			if (sourceLabels.length === 0) return locations.join("/");
			return `${locations.join("/")}（${Array.from(new Set(sourceLabels)).join("/")}）`;
		}
		getRelatedGroups(card, groups) {
			return groups.filter((group) => group.cards.has(card));
		}
		buildItem(card, relatedGroups) {
			if (!isAmbiguousKnownCard(card)) return null;
			return {
				card,
				candidateSeats: Array.from(card.seats, Number).sort((a, b) => a - b),
				groups: relatedGroups,
				description: this.formatCardDescription(card, relatedGroups)
			};
		}
		hasContainerLocationCandidates(card) {
			if (!card.hasLocationCandidates()) return false;
			return getContainerLocationCandidates(card.locationCandidates).length > 0;
		}
	};
	var CardLocationIndex = class {
		room = null;
		cursor = null;
		constructor() {
			this.knownHandBySeat = new Map();
			this.candidateHandBySeat = new Map();
			this.equipBySeat = new Map();
			this.judgeBySeat = new Map();
			this.markBySeatAndSpell = new Map();
			this.publicByZone = new Map();
			this.projections = new WeakMap();
			this.containerDependentCards = new Set();
		}
		rebuild(room, options = {}) {
			const { record = true } = options;
			this.knownHandBySeat.clear();
			this.candidateHandBySeat.clear();
			this.equipBySeat.clear();
			this.judgeBySeat.clear();
			this.markBySeatAndSpell.clear();
			this.publicByZone.clear();
			this.projections = new WeakMap();
			this.room = room;
			this.containerDependentCards = new Set();
			room.zones.forEach((zone, zoneID) => {
				this.publicByZone.set(zoneID, [...zone.cards]);
			});
			room.players.forEach((player) => {
				this.knownHandBySeat.set(player.seatID, []);
				this.candidateHandBySeat.set(player.seatID, []);
				this.equipBySeat.set(player.seatID, []);
				this.judgeBySeat.set(player.seatID, []);
				this.markBySeatAndSpell.set(player.seatID, new Map());
			});
			room.trackedCards.forEach((card) => {
				const targets = this.projectCard(room, card);
				targets.forEach((target) => {
					const list = this.listForTarget(target, true);
					if (list) list.push(card);
				});
				this.projections.set(card, {
					location: card.location,
					targets
				});
				if (this.cardHasContainerCandidates(card)) this.containerDependentCards.add(card);
			});
			this.cursor = room.dirtyCardLog.cursor;
		}
		applyDirtyCardEvents(room, options = {}) {
			const changes = room.dirtyCardLog.consume(this.cursor);
			if (changes.overflowed) {
				this.rebuild(room);
				room.players.forEach((_, seatID) => options.affectedSeats?.add(seatID));
				return false;
			}
			const affectedCards = changes.cards;
			const affectedZones = new Set();
			for (const zoneID of options.dirtyPublicZones ?? []) if (room.zones.has(zoneID)) affectedZones.add(zoneID);
			affectedCards.forEach((card) => {
				const previousLocation = this.projections.get(card)?.location;
				if (previousLocation && room.zones.has(previousLocation)) affectedZones.add(previousLocation);
				this.applyCardChange(room, card, options.affectedSeats);
				if (room.zones.has(card.location)) affectedZones.add(card.location);
			});
			if (this.containerDependentCards.size > 0) {
				for (const card of Array.from(this.containerDependentCards)) if (!affectedCards.has(card)) this.applyCardChange(room, card, options.affectedSeats);
			}
			if (affectedZones.size > 0) this.refreshPublicZones(room, affectedZones);
			this.cursor = changes.cursor;
			return true;
		}
		applyCardChange(room, card, affectedSeats) {
			const previous = this.projections.get(card);
			if (previous) previous.targets.forEach((target) => {
				affectedSeats?.add(target.seat);
				this.removeProjection(card, target);
			});
			const targets = this.projectCard(room, card);
			targets.forEach((target) => {
				affectedSeats?.add(target.seat);
				this.insertProjectionOrdered(card, target);
			});
			this.projections.set(card, {
				location: card.location,
				targets
			});
			if (this.cardHasContainerCandidates(card)) this.containerDependentCards.add(card);
			else this.containerDependentCards.delete(card);
		}
		refreshPublicZones(room, zoneIDs) {
			for (const zoneID of zoneIDs) if (room.zones.has(zoneID)) this.publicByZone.set(zoneID, [...room.getZone(zoneID).cards]);
		}
		cardHasContainerCandidates(card) {
			if (!card.hasLocationCandidates()) return false;
			return getContainerLocationCandidates(card.locationCandidates).length > 0;
		}
		projectCard(room, card) {
			if (card.location !== "player") return [];
			const targets = [];
			const locationCandidates = card.locationCandidates;
			const playerCandidates = getPlayerLocationCandidates(locationCandidates);
			const containerCandidates = getContainerLocationCandidates(locationCandidates).flatMap((candidate) => room.resolveEquipmentContainerLocationCandidates(candidate));
			if (playerCandidates.length > 0 || containerCandidates.length > 0) {
				if (card.isKnown !== true) return targets;
				[...playerCandidates, ...containerCandidates].forEach((candidate) => {
					if (candidate.subZone === "hand") {
						targets.push({
							bucket: "candidateHand",
							seat: Number(candidate.seatID)
						});
						return;
					}
					if (candidate.subZone === "equip" || candidate.subZone === "judge") {
						targets.push({
							bucket: candidate.subZone === "equip" ? "equip" : "judge",
							seat: Number(candidate.seatID)
						});
						return;
					}
					if (candidate.subZone === "mark" && candidate.spellID !== null) targets.push({
						bucket: "mark",
						seat: Number(candidate.seatID),
						spellID: candidate.spellID
					});
				});
				return targets;
			}
			const seats = card.seats;
			if (card.subZone === "hand") {
				if (card.isKnown !== true) return targets;
				if (seats.size === 1) {
					const [seatID] = seats;
					targets.push({
						bucket: "knownHand",
						seat: Number(seatID)
					});
				} else if (seats.size > 1) seats.forEach((seatID) => {
					targets.push({
						bucket: "candidateHand",
						seat: Number(seatID)
					});
				});
				return targets;
			}
			if (card.subZone === "equip" || card.subZone === "judge") {
				if (seats.size !== 1) return targets;
				const [seatID] = seats;
				targets.push({
					bucket: card.subZone === "equip" ? "equip" : "judge",
					seat: Number(seatID)
				});
				return targets;
			}
			if (card.subZone === "mark" && card.spellID !== null) {
				if (card.isKnown !== true) return targets;
				const spellID = card.spellID;
				seats.forEach((seatID) => {
					targets.push({
						bucket: "mark",
						seat: Number(seatID),
						spellID
					});
				});
			}
			return targets;
		}
		listForTarget(target, create) {
			if (target.bucket === "mark") {
				const spellMap = this.markBySeatAndSpell.get(Number(target.seat));
				if (!spellMap) return null;
				let list = spellMap.get(target.spellID);
				if (!list) {
					if (!create) return null;
					list = [];
					spellMap.set(target.spellID, list);
				}
				return list;
			}
			return (target.bucket === "knownHand" ? this.knownHandBySeat : target.bucket === "candidateHand" ? this.candidateHandBySeat : target.bucket === "equip" ? this.equipBySeat : this.judgeBySeat).get(Number(target.seat)) ?? null;
		}
		insertProjectionOrdered(card, target) {
			const list = this.listForTarget(target, true);
			if (list) this.spliceOrdered(list, card);
		}
		removeProjection(card, target) {
			const list = this.listForTarget(target, false);
			if (!list) return;
			const index = list.indexOf(card);
			if (index !== -1) list.splice(index, 1);
			if (target.bucket === "mark" && list.length === 0) this.markBySeatAndSpell.get(Number(target.seat))?.delete(target.spellID);
		}
		spliceOrdered(list, card) {
			const key = this.orderOf(card);
			let index = list.length;
			while (index > 0 && this.orderOf(list[index - 1]) > key) index -= 1;
			list.splice(index, 0, card);
		}
		orderOf(card) {
			return this.room.getCardOrder(card);
		}
	};
	var PLAYER_HAND_CARD_STATUSES = [CARD_INSTANCE_STATUS.UNKNOWN, CARD_INSTANCE_STATUS.APPEARED];
	function hasCardsAtPublicPosition(zoneCards, cards, position) {
		if (cards.length === 0 || zoneCards.length < cards.length) return false;
		if (position === 65280) {
			const offset = zoneCards.length - cards.length;
			return cards.every((card, index) => zoneCards[offset + index] === card);
		}
		if (position === 0) {
			const len = cards.length;
			return cards.every((_, index) => zoneCards[index] === cards[len - 1 - index]);
		}
		return false;
	}
	var RoomPublicZones = class {
		constructor(room) {
			this.room = room;
		}
		getExchangeBatch(batchKey) {
			return this.room.exchangeZone.getExchangeBatch(batchKey);
		}
		deleteExchangeBatch(batchKey) {
			this.room.exchangeZone.deleteExchangeBatch(batchKey);
		}
		placePublicRevealCards(knownCards, zoneName, options = {}, logger = trackerLogger) {
			const room = this.room;
			const position = options.position ?? 65280;
			const targetZone = room.zones.get(zoneName);
			const placeableCards = [];
			const skippedCards = [];
			knownCards.forEach((card) => {
				if (card.location === "player") {
					skippedCards.push(card);
					return;
				}
				if (targetZone?.cards.includes(card) || card.location === zoneName) {
					placeableCards.push(card);
					return;
				}
				if (card.location === "outside" || card.location === "suspended") {
					placeableCards.push(card);
					return;
				}
				if (!room.zones.has(card.location)) {
					placeableCards.push(card);
					return;
				}
				skippedCards.push(card);
			});
			if (skippedCards.length > 0) {}
			placeableCards.forEach((card) => {
				room.removeCardsFromConstraintGroups([card]);
				card.confirmKnown();
			});
			const missingCards = placeableCards.filter((card) => !targetZone?.cards.includes(card));
			const repositionCards = options.cardIDsTopFirst === true && position === 65280 ? [...placeableCards].reverse() : placeableCards;
			const cardsToPlace = options.reposition === true && targetZone !== void 0 && placeableCards.length > 0 && !hasCardsAtPublicPosition(targetZone.cards, repositionCards, position) ? repositionCards : missingCards;
			if (cardsToPlace.length > 0) targetZone?.add(cardsToPlace, position);
			room.resolveConstraints();
		}
		restorePileCount(cardCount) {
			const pile = this.room.getZone("pile");
			const knownCards = pile.cards.filter((card) => card.id > 0 && card.isKnown);
			this.room.identity.registerAmbiguousOutsideGroup(knownCards.map((card) => card.id));
			knownCards.forEach((card) => {
				this.room.anonymizeLocatedIdentity(card, "reconnect:pileCount");
			});
			pile.replaceAll(this.resizeShuffledPile([...pile.cards], cardCount, "reconnect:pileCount"));
			this.room.identity.reconcilePileCount(cardCount);
		}
		resizeShuffledPile(cards, cardCount, reason = "shufflePile:protocolCount") {
			const missingCount = cardCount - cards.length;
			if (missingCount >= 0) return missingCount === 0 ? cards : [...this.room.createExternalCards([], missingCount), ...cards];
			const retiredCards = [];
			let excessCount = -missingCount;
			const retainedCards = cards.filter((card) => {
				if (excessCount === 0 || card.isKnown === true) return true;
				retiredCards.push(card);
				excessCount -= 1;
				return false;
			});
			this.clearCardsFromPublicZones(retiredCards);
			retiredCards.forEach((card) => {
				this.room.identity.releaseUnknownPlaceholderToOutside(card, reason);
			});
			return retainedCards;
		}
		clearCardsFromPublicZones(cards = []) {
			cards.forEach((card) => {
				this.room.zones.forEach((zone) => zone.removeCard(card));
			});
		}
		getPlayerHandCardIDs(seatID, options = {}) {
			const { includeCandidates = false, knownOnly = true } = options;
			const normalizedSeat = Number(seatID);
			const cardsByStatus = this.room.counter?.cardsByStatus;
			const appearedCards = cardsByStatus?.[CARD_INSTANCE_STATUS.APPEARED];
			return (knownOnly ? appearedCards ? Array.from(appearedCards) : this.room.cards : cardsByStatus ? PLAYER_HAND_CARD_STATUSES.flatMap((status) => Array.from(cardsByStatus[status] ?? [])) : this.room.cards).filter((card) => card.location === "player" && card.subZone === "hand" && (includeCandidates || !card.locationCandidates.some((candidate) => candidate.type === "player")) && card.seats.has(normalizedSeat) && (!knownOnly || card.isKnown === true)).map((card) => card.id).filter((id) => id > 0);
		}
	};
	var RoomShuffle = class {
		room;
		setPileCountKnown;
		constructor(room, setPileCountKnown) {
			this.room = room;
			this.setPileCountKnown = setPileCountKnown;
		}
		shufflePile(options = {}) {
			this.room.pileOrder.clear();
			const pile = this.room.getZone("pile");
			const discard = this.room.getZone("discard");
			const normalizedCardCount = options.cardCount !== null && options.cardCount !== void 0 ? Math.floor(options.cardCount) : NaN;
			const hasProtocolPileCount = Number.isFinite(normalizedCardCount) && normalizedCardCount >= 0;
			this.setPileCountKnown(hasProtocolPileCount);
			const remainingPileCards = [...pile.cards];
			const recycledCards = [...discard.cards];
			const projectedPileCount = remainingPileCards.length + recycledCards.length;
			const targetPileCount = hasProtocolPileCount ? normalizedCardCount : projectedPileCount;
			const knownRemainingPileCards = remainingPileCards.filter((card) => card.id > 0 && card.isKnown === true);
			const ambiguousRemainingPileCards = knownRemainingPileCards.length > targetPileCount ? knownRemainingPileCards : [];
			const shuffleIdentityCards = [...recycledCards, ...ambiguousRemainingPileCards];
			const knownDiscardIdentityIDsBefore = shuffleIdentityCards.map((card) => card.id).filter((cardID) => cardID > 0);
			const identityMove = {
				eventType: "shuffleDiscardIntoPile",
				fromZone: 2,
				toZone: 9,
				cardIDs: [],
				cardCount: targetPileCount,
				pileCountBefore: remainingPileCards.length,
				visiblePileIdentityIDsAfter: ambiguousRemainingPileCards.length > 0 ? [] : this.room.identity.collectVisiblePileTopIdentityIDs(),
				ambiguousDiscardRecycleGroups: options.ambiguousDiscardRecycleGroups
			};
			const shuffleTransition = this.applyPileIdentityShuffleBeforePhysicalMove(identityMove, targetPileCount, Math.max(0, targetPileCount - remainingPileCards.length), knownDiscardIdentityIDsBefore);
			const closesPileGeneration = shuffleTransition?.closesGeneration === true;
			const recycledIdentityIDs = new Set(shuffleTransition?.recycledIdentityIDs ?? knownDiscardIdentityIDsBefore);
			const expiringIdentityIDs = shuffleTransition?.expiringIdentityIDs ?? [];
			const identityContext = `move:${identityMove.eventType}`;
			const newlySuspendedCardIDs = [];
			const rebuildPileAfterShuffle = () => {
				for (let i = recycledCards.length - 1; i > 0; i -= 1) {
					const randomIndex = Math.floor(Math.random() * (i + 1));
					const recycledCard = recycledCards[randomIndex];
					recycledCards[randomIndex] = recycledCards[i];
					recycledCards[i] = recycledCard;
				}
				const rebuiltPileCards = this.room.publicZones.resizeShuffledPile([...recycledCards, ...remainingPileCards], targetPileCount);
				pile.replaceAll(rebuiltPileCards);
				return rebuiltPileCards;
			};
			if (closesPileGeneration) {
				const suspensionResult = this.room.identity.suspendUnresolvedPileIdentitiesForShuffle(expiringIdentityIDs, recycledIdentityIDs);
				newlySuspendedCardIDs.push(...suspensionResult.suspendedIdentityIDs);
			}
			if (shuffleIdentityCards.length > 0) shuffleIdentityCards.forEach((card) => {
				if (card.id <= 0) return;
				this.room.anonymizeLocatedIdentity(card, "shufflePile:recycledIdentity");
			});
			recycledCards.forEach((card) => card.reset());
			this.room.removeCardsFromConstraintGroups(remainingPileCards);
			this.room.removeCardsFromConstraintGroups(recycledCards);
			const rebuiltPileCards = rebuildPileAfterShuffle();
			const actualPileCount = pile.cards.length;
			const rebuiltPileCount = rebuiltPileCards.length;
			const discardCountAfterShuffle = discard.cards.length;
			if (actualPileCount !== targetPileCount || actualPileCount !== rebuiltPileCount || discardCountAfterShuffle !== 0) {
				if (trackerLogger.enabled !== false) trackerLogger.warn("洗牌后实际牌堆实体数量不一致", {
					reason: "shufflePile:actualPileConsistency",
					targetPileCount,
					actualPileCount,
					rebuiltPileCount,
					discardCountAfterShuffle,
					rebuiltPileCardIDs: rebuiltPileCards.map((card) => card.id),
					actualPileCardIDs: pile.cards.map((card) => card.id)
				});
			}
			if (newlySuspendedCardIDs.length > 0) {}
			this.room.identity.anonymizePileCohortIdentityEntities(identityContext);
			this.room.detachedKnownCards.forEach((card) => {
				card.removePublicCandidates((candidate) => candidate.zone === "pile" || candidate.zone === "discard");
			});
			this.room.resolveConstraints();
		}
		applyPileIdentityShuffleBeforePhysicalMove(move, pileCountAfter, discardCountBefore, knownDiscardIdentityIDsBefore) {
			try {
				const result = this.room.identity.commitShuffle({
					...move,
					discardCountBefore,
					knownDiscardIdentityIDsBefore,
					pileCountAfter,
					discardCountAfter: 0
				});
				if (result.committed && result.shuffleTransition) return result.shuffleTransition;
				if (trackerLogger.enabled !== false) trackerLogger.warn("洗牌前牌堆身份账本事务未提交，已跳过旧世代身份暂停", {
					move,
					pileCountAfter,
					discardCountBefore,
					knownDiscardIdentityIDsBefore
				});
			} catch (error) {
				if (trackerLogger.enabled !== false) trackerLogger.warn("洗牌前牌堆身份账本更新失败，已跳过旧世代身份暂停", {
					error,
					move,
					pileCountAfter,
					discardCountBefore,
					knownDiscardIdentityIDsBefore
				});
			}
			return null;
		}
	};
	function syncPlayerViewGroups(room, seatIDs) {
		const idx = room.locationIndex;
		(seatIDs === void 0 ? Array.from(room.players.values()) : Array.from(seatIDs, (seatID) => room.getPlayer(seatID)).filter((player) => Boolean(player))).forEach((player) => {
			const seat = player.seatID;
			const knownHand = idx.knownHandBySeat.get(seat) ?? [];
			const candidateHand = idx.candidateHandBySeat.get(seat) ?? [];
			const equip = idx.equipBySeat.get(seat) ?? [];
			const judge = idx.judgeBySeat.get(seat) ?? [];
			const mark = idx.markBySeatAndSpell.get(seat) ?? new Map();
			player.knownHandCards = syncStableCardList(player.knownHandCards, knownHand);
			player.candidateHandCards = syncStableCardList(player.candidateHandCards, candidateHand);
			player.equipCards = syncStableCardList(player.equipCards, equip);
			player.judgeCards = syncStableCardList(player.judgeCards, judge);
			for (const spellID of player.markCards.keys()) if (!mark.has(spellID)) player.markCards.delete(spellID);
			mark.forEach((spellCards, spellID) => {
				player.markCards.set(spellID, syncStableCardList(player.markCards.get(spellID) ?? [], spellCards));
			});
		});
	}
	function syncStableCardList(existingCards = [], currentCards = []) {
		const currentSet = new Set(currentCards);
		const existingSet = new Set(existingCards);
		const nextCards = existingCards.filter((card) => currentSet.has(card));
		currentCards.forEach((card) => {
			if (!existingSet.has(card)) nextCards.push(card);
		});
		return nextCards;
	}
	function handPosition(seat) {
		return -1 - seat;
	}
	function distinct(rows) {
		return [...new Map(rows.map((row) => [row.join(","), row])).values()];
	}
	function selectColumns(group, columns) {
		if (columns.length === group.ids.length && columns.every((column, i) => column === i)) return group;
		return {
			ids: columns.map((index) => group.ids[index]),
			rows: distinct(group.rows.map((row) => columns.map((index) => row[index])))
		};
	}
	function takeOrdered(group, start, count, destination, knownIDs) {
		const columns = knownIDs.map((id) => group.ids.indexOf(id));
		const otherCount = columns.filter((column) => column < 0).length;
		const inRange = (depth) => depth >= start && depth < start + count;
		const rows = group.rows.filter((row) => columns.every((column) => column < 0 || inRange(row[column])) && count - row.filter(inRange).length >= otherCount);
		return {
			ids: group.ids,
			rows: distinct(rows.map((row) => row.map((depth) => inRange(depth) ? destination : depth >= start + count ? depth - count : depth)))
		};
	}
	var MAX_JOINT_ROWS = 256;
	function takeSelection(sources, limit, count, destination, knownIDs, endpoint) {
		let group = sources[0];
		for (const source of sources.slice(1)) {
			if (group.rows.length * source.rows.length > MAX_JOINT_ROWS) return;
			const rows = group.rows.flatMap((row) => source.rows.filter((other) => other.every((depth) => depth < 0 || !row.includes(depth))).map((other) => row.concat(other)));
			group = {
				ids: group.ids.concat(source.ids),
				rows
			};
		}
		if (endpoint !== void 0 || count === limit) return takeOrdered(group, endpoint ?? 0, count, destination, knownIDs);
		let rows = group.rows;
		for (let taken = 0; taken < count; taken++) {
			const next = new Map();
			const required = knownIDs[taken];
			const requiredColumn = required === void 0 ? -1 : group.ids.indexOf(required);
			for (const row of rows) {
				const occupied = new Map();
				const choices = new Set([0]);
				row.forEach((depth, column) => {
					if (depth < 0 || depth >= limit - taken) return;
					occupied.set(depth, column);
					choices.add(depth);
					choices.add(depth + 1);
				});
				for (const depth of choices) {
					if (depth >= limit - taken) continue;
					const column = occupied.get(depth);
					if (requiredColumn >= 0 && column !== requiredColumn) continue;
					if (required !== void 0 && requiredColumn < 0 && column !== void 0) continue;
					const updated = row.map((position) => position === depth ? destination : position > depth ? position - 1 : position);
					next.set(updated.join(","), updated);
					if (next.size > MAX_JOINT_ROWS) return;
				}
			}
			rows = [...next.values()];
		}
		return {
			ids: group.ids,
			rows
		};
	}
	function getLocationCandidates(positions, pileSize) {
		const candidates = [];
		let minDepth = pileSize;
		let maxDepth = -1;
		for (const position of positions) {
			if (position < 0) {
				candidates.push({
					type: "player",
					seatID: -1 - position,
					subZone: "hand"
				});
				continue;
			}
			minDepth = Math.min(minDepth, position);
			maxDepth = Math.max(maxDepth, position);
		}
		if (maxDepth >= 0) {
			const topCount = maxDepth + 1;
			const bottomCount = pileSize - minDepth;
			const edge = topCount <= bottomCount ? POSITION_TOP : 0;
			candidates.push({
				type: "public",
				...createPublicCandidate("pile", edge, Math.min(topCount, bottomCount))
			});
		}
		return candidates;
	}
	var RoomPileOrder = class {
		room;
		group;
		slots;
		constructor(room) {
			this.room = room;
		}
		tracks(id) {
			if (this.group) return this.group.ids.includes(id);
			if (!this.slots) return false;
			const card = this.room.cardIndex.get(id);
			return Boolean(card && this.slots.cards.has(card));
		}
		clearSlots() {
			if (!this.slots) return;
			this.room.constraintGroups.delete(this.slots.id);
			this.room.markConstraintGroupsDirty("pileSelection");
			this.slots = void 0;
		}
		clear(observed = []) {
			if (!this.group && !this.slots) return;
			const ids = this.group?.ids ?? Array.from(this.slots?.cards ?? [], (card) => card.id);
			this.group = void 0;
			this.clearSlots();
			this.release(ids, observed);
		}
		release(ids, observed = []) {
			const released = [];
			for (const id of ids) {
				if (observed.includes(id)) continue;
				const card = this.room.cardIndex.get(id);
				if (card && this.room.detachedKnownCards.has(card)) {
					this.room.identity.releaseDetachedKnownCard(card);
					released.push(id);
				}
			}
			if (released.length) this.room.identity.anonymizeKnownPileIdentities(released, "pileSelection:clear");
		}
		prepareMove(context) {
			const { from, to, targetHandSeat, sourceHandSeat, knownIDs, unknownCount } = context;
			const fromPile = from.type === "public" && from.zone === "pile";
			const toPile = to.type === "public" && to.zone === "pile";
			if (!this.group && this.slots) {
				const changesHand = sourceHandSeat !== null && this.slots.candidateSeats.has(sourceHandSeat);
				if (toPile || from.type === "unresolved" || knownIDs.some((id) => this.tracks(id)) || unknownCount > 0 && (fromPile || changesHand)) this.clear();
				else return;
			}
			if (toPile || from.type === "unresolved") {
				this.clear();
				return;
			}
			if (fromPile) {
				if (targetHandSeat !== null || knownIDs.length && !unknownCount) return this.takeFromPile(context, targetHandSeat);
				this.clear();
				return;
			}
			if (!this.group) return;
			if (sourceHandSeat !== null) return this.observeHand(context, sourceHandSeat);
			if (knownIDs.some((id) => this.tracks(id))) this.clear();
		}
		observeHand(context, seat) {
			const group = this.group;
			const shown = new Set(context.knownIDs);
			const position = handPosition(seat);
			const columns = group.ids.flatMap((id, index) => shown.has(id) ? [index] : []);
			if (!columns.length && !group.rows.some((row) => row.includes(position))) return;
			if (context.unknownCount) {
				this.clear();
				return;
			}
			const maxTracked = context.sourceHandTotalBefore - (shown.size - columns.length);
			const rows = group.rows.filter((row) => columns.every((column) => row[column] === position) && (!context.sourceHandTotalObserved || row.filter((value) => value === position).length <= maxTracked));
			if (!rows.length) {
				this.clear();
				return;
			}
			this.clearSlots();
			const retained = group.ids.flatMap((id, index) => shown.has(id) ? [] : [index]);
			this.group = retained.length ? selectColumns({
				ids: group.ids,
				rows
			}, retained) : void 0;
			return () => this.project();
		}
		takeFromPile(context, seat) {
			const { from, cardCount, knownIDs, unknownCount, sourceCards, pileSelection } = context;
			if (from.type !== "public" || !cardCount) return;
			const selection = pileSelection === "random" || typeof pileSelection === "object";
			if (!this.group && !(selection && unknownCount && this.room.pileIdentityLedger.knownPileIdentityIDs.size)) return;
			const pile = this.room.getZone("pile").cards;
			const size = pile.length;
			const width = Math.min(typeof pileSelection === "object" ? pileSelection.topCount : size, size);
			const explicitEndpoint = sourceCards?.length === cardCount && this.room.getPublicEndpointCards("pile", cardCount, from.position).every((card) => sourceCards.includes(card));
			const ordered = (context.moveType ?? context.sourceEvent?.raw?.MoveType) === MOVE_TYPE.DRAW || explicitEndpoint;
			const skillGain = selection && unknownCount > 0 && !ordered;
			if (!this.room.isPileCountKnown || cardCount > size || context.anonymizeCards.length || sourceCards?.length && !explicitEndpoint || unknownCount && !skillGain && !ordered) {
				this.clear();
				return;
			}
			if (skillGain && cardCount < width) this.clear();
			const prior = this.group;
			const sources = skillGain ? this.captureSelection(context, pile, width) : prior ? [prior] : [];
			if (!sources.length) return;
			this.clearSlots();
			const destination = seat === null ? Number.NEGATIVE_INFINITY : handPosition(seat);
			const start = from.position === 0 ? size - cardCount : 0;
			const next = takeSelection(sources, width, cardCount, destination, knownIDs, ordered ? start : void 0);
			if (!next) {
				this.group = void 0;
				return () => {
					if (!prior && skillGain && seat !== null && pile.length === size - cardCount) this.projectBatch(sources, context, seat, width);
					else this.release(sources.flatMap((source) => source.ids));
				};
			}
			if (!next.rows.length) {
				this.release(next.ids);
				this.group = void 0;
				return;
			}
			const retained = next.ids.flatMap((id, index) => seat === null && knownIDs.includes(id) ? [] : [index]);
			this.group = retained.length ? selectColumns(next, retained) : void 0;
			const departures = next.ids.filter((id, i) => this.room.pileIdentityLedger.knownPileIdentityIDs.has(id) && this.room.detachedKnownCards.has(this.room.cardIndex.get(id)) && next.rows.some((row) => row[i] < 0));
			if (departures.length) this.room.identity.anonymizeKnownPileIdentities(departures, "pileSelection:draw");
			return () => {
				if (pile.length === size - cardCount) this.project();
				else this.clear();
			};
		}
		captureSelection(context, pile, width) {
			const sources = this.group ? [this.group] : [];
			const affected = new Set();
			const released = [];
			for (const id of this.room.pileIdentityLedger.knownPileIdentityIDs) {
				const card = this.room.cardIndex.get(id);
				if (!card?.publicCandidates.some((candidate) => candidate.zone === "pile" && (candidate.position !== "bottom" || pile.length - (candidate.count ?? pile.length) < width))) continue;
				if (!this.tracks(id)) {
					const range = this.captureRange(card, pile);
					if (!range || !range.rows.some(([depth]) => depth < width)) continue;
					sources.push(range);
				}
				if (this.room.detachedKnownCards.has(card)) released.push(id);
				else if (!context.knownIDs.includes(id)) affected.add(card);
			}
			const ids = [];
			const depths = [];
			for (let depth = 0; depth < width; depth++) {
				const card = pile[pile.length - 1 - depth];
				if (!card.isKnown || card.id <= 0) continue;
				if (!sources.some((source) => source.ids.includes(card.id))) {
					ids.push(card.id);
					depths.push(depth);
				}
				if (!context.knownIDs.includes(card.id)) affected.add(card);
			}
			if (ids.length) sources.push({
				ids,
				rows: [depths]
			});
			this.room.removeCardsFromConstraintGroups([...affected]);
			for (const card of affected) {
				const id = this.room.anonymizeLocatedIdentity(card, "pileSelection");
				if (id !== null) released.push(id);
			}
			if (released.length) this.room.identity.anonymizeKnownPileIdentities(released, "pileSelection");
			return sources;
		}
		captureRange(card, pile) {
			const rows = [];
			for (let depth = 0; depth < pile.length; depth++) {
				const slot = pile[pile.length - 1 - depth];
				if (!slot.isAnonymous && !slot.publicCandidates.length) continue;
				if (card.publicCandidates.some((candidate) => {
					if (candidate.zone !== "pile") return false;
					const count = candidate.count ?? pile.length;
					if (candidate.position === "top") return depth < count;
					if (candidate.position === "bottom") return pile.length - depth <= count;
					return true;
				})) rows.push([depth]);
			}
			if (rows.length) return {
				ids: [card.id],
				rows
			};
		}
		projectBatch(sources, move, seat, width) {
			const size = this.room.getZone("pile").cards.length;
			const cards = [];
			for (const group of sources) group.ids.forEach((id, column) => {
				if (move.knownIDs.includes(id)) return;
				const card = this.room.identity.ensureDetachedKnownIdentity(id);
				if (!card || !this.room.detachedKnownCards.has(card)) return;
				const positions = new Set();
				for (const row of group.rows) {
					const depth = row[column];
					if (depth >= width) {
						positions.add(depth - move.cardCount);
						continue;
					}
					positions.add(handPosition(seat));
					if (width > move.cardCount) {
						positions.add(Math.max(0, depth - move.cardCount));
						positions.add(Math.min(depth, width - move.cardCount - 1));
					}
				}
				card.setLocationCandidates(getLocationCandidates(positions, size), "pileSelection");
				cards.push(card);
			});
			const hand = createLocationCandidateKey({
				type: "player",
				seatID: seat,
				subZone: "hand"
			});
			if (cards.length) this.setSlots(cards, new Map([[hand, {
				min: 0,
				max: move.unknownCount
			}]]), [seat]);
		}
		observePile(ids) {
			if (!this.group || !ids.length) return false;
			const pile = this.room.getZone("pile").cards;
			const observed = new Map();
			for (const id of ids) {
				const card = this.room.cardIndex.get(id);
				const index = card ? pile.indexOf(card) : -1;
				if (index >= 0) observed.set(id, pile.length - 1 - index);
			}
			const occupied = new Set(observed.values());
			return this.refine((id, depth) => observed.has(id) ? depth === observed.get(id) : !occupied.has(depth));
		}
		observeRange(ids, start, end) {
			this.refine((id, depth) => !ids.includes(id) || depth >= start && depth < end, ids);
		}
		refine(accept, observed) {
			const group = this.group;
			if (!group) return false;
			const rows = group.rows.filter((row) => row.every((depth, i) => accept(group.ids[i], depth)));
			if (rows.length === group.rows.length) return false;
			if (!rows.length) this.clear(observed);
			else {
				group.rows = rows;
				this.project();
			}
			return true;
		}
		project() {
			const group = this.group;
			if (!group) return;
			this.clearSlots();
			const pile = this.room.getZone("pile").cards;
			const revealedInPile = [];
			const revealedInHand = [];
			const uncertain = [];
			const columns = [];
			const retained = [];
			const ledger = this.room.pileIdentityLedger;
			for (const [index, id] of group.ids.entries()) {
				const positions = new Set(group.rows.map((row) => row[index]));
				const first = group.rows[0][index];
				if (positions.size === 1 && this.bind(id, first, pile)) {
					const inPile = first >= 0;
					if (!ledger.locatedIdentityIDs.has(id) || ledger.knownPileIdentityIDs.has(id) !== inPile) (inPile ? revealedInPile : revealedInHand).push(id);
					if (inPile) retained.push(index);
					continue;
				}
				const card = this.room.identity.ensureDetachedKnownIdentity(id);
				if (!card || !this.room.detachedKnownCards.has(card)) continue;
				card.setLocationCandidates(getLocationCandidates(positions, pile.length), "pileSelection");
				if ([...positions].every((p) => p >= 0) && !ledger.knownPileIdentityIDs.has(id)) revealedInPile.push(id);
				uncertain.push(card);
				columns.push(index);
				retained.push(index);
			}
			this.group = uncertain.length ? selectColumns(group, retained) : void 0;
			const seats = new Set(uncertain.flatMap((card) => [...card.seats]));
			const slots = new Map();
			for (const seat of seats) {
				const position = handPosition(seat);
				const counts = group.rows.map((row) => columns.reduce((sum, i) => sum + Number(row[i] === position), 0));
				slots.set(createLocationCandidateKey({
					type: "player",
					seatID: seat,
					subZone: "hand"
				}), {
					min: Math.min(...counts),
					max: Math.max(...counts)
				});
			}
			if (slots.size) this.setSlots(uncertain, slots, [...seats]);
			for (const [location, cardIDs] of [["pile", revealedInPile], ["outside", revealedInHand]]) if (cardIDs.length) this.room.identity.commitReveal({
				cardIDs,
				location,
				pileCountAfter: pile.length,
				discardCountAfter: this.room.getZone("discard").cards.length
			});
		}
		setSlots(cards, slots, seats) {
			this.slots = this.room.createConstraintGroup({
				cards,
				candidateSeats: seats,
				expectedSlotsByLocation: slots,
				known: true,
				sourceEvent: {
					type: "pileSelection",
					label: "牌堆暗取"
				}
			});
		}
		bind(id, position, pile) {
			const existing = this.room.cardIndex.get(id);
			if (position >= 0) {
				const slot = pile[pile.length - 1 - position];
				if (slot?.id === id) return true;
				if (!slot?.isAnonymous || this.room.materialize(id, slot) !== slot) return false;
				this.room.markPublicZoneDirty("pile");
				return true;
			}
			const seat = -1 - position;
			if (existing?.location === "player" && !this.room.detachedKnownCards.has(existing) && existing.owner === seat && existing.subZone === "hand" && !existing.hasLocationCandidates()) return true;
			const target = this.room.refreshPlayerSnapshot().find((card) => card.isAnonymous && card.owner === seat && card.subZone === "hand" && !card.hasLocationCandidates());
			return Boolean(target && this.room.materialize(id, target) === target);
		}
	};
	function toSeatSet(seats) {
		if (seats === null || seats === void 0) return new Set();
		return new Set(typeof seats === "number" ? [seats] : seats);
	}
	var Zone = class {
		_orderedCards;
		constructor(zoneID, room) {
			this.zoneID = zoneID;
			this.room = room;
			this._orderedCards = [];
		}
		get cards() {
			return this._orderedCards;
		}
		removeCard(card) {
			const idx = this._orderedCards.indexOf(card);
			if (idx === -1) return false;
			this._orderedCards.splice(idx, 1);
			this.room.markPublicZoneDirty(this.zoneID);
			return true;
		}
		replaceCard(oldCard, nextCard) {
			this.replaceReferences(oldCard, nextCard);
			this.room.zones.forEach((zone) => {
				if (zone !== this) zone.removeCard(nextCard);
			});
			if (nextCard !== oldCard) this.removeCard(nextCard);
			const idx = this._orderedCards.indexOf(oldCard);
			if (idx === -1) {
				this._orderedCards.push(nextCard);
				this.room.markPublicZoneDirty(this.zoneID);
				return false;
			}
			this._orderedCards[idx] = nextCard;
			this.room.markPublicZoneDirty(this.zoneID);
			return true;
		}
		add(nodes, position = POSITION_TOP) {
			const cardsToAdd = Array.isArray(nodes) ? nodes : [nodes];
			cardsToAdd.forEach((card) => {
				this.room.zones.forEach((zone) => {
					if (zone !== this) zone.removeCard(card);
				});
				card.moveToPublicZone(this.zoneID);
				this.removeCard(card);
			});
			if (!insertCardsAtProtocolPosition(this._orderedCards, cardsToAdd, position)) this._orderedCards.push(...cardsToAdd);
			if (cardsToAdd.length > 0) this.room.markPublicZoneDirty(this.zoneID);
		}
		replaceAll(cards, position = POSITION_TOP) {
			const orderedCards = position === 0 ? [...cards].reverse() : [...cards];
			const incomingCards = new Set(orderedCards);
			const currentCards = new Set(this._orderedCards);
			this.room.zones.forEach((zone) => {
				if (zone === this) return;
				zone._orderedCards = zone._orderedCards.filter((card) => !incomingCards.has(card));
			});
			this._orderedCards.forEach((card) => {
				if (!incomingCards.has(card)) card.moveToPublicZone("exile");
			});
			orderedCards.forEach((card) => {
				if (!currentCards.has(card) || card.location !== this.zoneID) card.moveToPublicZone(this.zoneID);
			});
			this._orderedCards = orderedCards;
			this.room.zones.forEach((_zone, zoneID) => this.room.markPublicZoneDirty(zoneID));
		}
		remove(count, position = POSITION_TOP) {
			const zoneCards = this._orderedCards;
			if (zoneCards.length === 0) return [];
			const toRemoveCount = Math.min(count, zoneCards.length);
			let popped;
			if (position === 0) popped = zoneCards.splice(0, toRemoveCount);
			else popped = zoneCards.splice(-toRemoveCount).reverse();
			if (toRemoveCount > 0) this.room.markPublicZoneDirty(this.zoneID);
			return popped;
		}
		removeHidden(count, position, topCount = this._orderedCards.length) {
			const cards = this._orderedCards;
			const first = Math.max(0, cards.length - topCount);
			const fromBottom = position === 0;
			const indices = [];
			for (let index = fromBottom ? first : cards.length - 1; index >= first && index < cards.length && indices.length < count; index += fromBottom ? 1 : -1) if (!cards[index].isKnown) indices.push(index);
			const selected = indices.map((index) => cards[index]);
			if (position === 0) indices.reverse();
			for (const index of indices) cards.splice(index, 1);
			if (selected.length) this.room.markPublicZoneDirty(this.zoneID);
			return selected;
		}
		replaceReferences(_previous, _next) {}
		clear() {
			const hadCards = this._orderedCards.length > 0;
			this._orderedCards.forEach((card) => {
				card.moveToPublicZone("exile");
			});
			this._orderedCards = [];
			if (hadCards) this.room.markPublicZoneDirty(this.zoneID);
		}
	};
	var ExchangeBatch = class {
		key;
		zone;
		members = [];
		pendingSnapshot = null;
		constructor(key, zone) {
			this.key = key;
			this.zone = zone;
		}
		get cards() {
			if (this.pendingSnapshot) {
				const candidates = this.candidateCards;
				const captured = this.zone.cards.filter((card) => !this.pendingSnapshot.has(card));
				this.members = [...new Set([...captured, ...candidates])];
				this.pendingSnapshot = null;
			}
			return this.members.filter((card) => card.location === "exchange" && this.zone.cards.includes(card));
		}
		get candidateCards() {
			return this.members.filter((card) => card.locationCandidates.some((candidate) => candidate.type === "outside" && candidate.zone === "exchange" && candidate.batchID === this.key));
		}
		stage(cards) {
			this.members = [...new Set(cards)];
			this.pendingSnapshot = null;
		}
		captureNextMove() {
			this.pendingSnapshot = new Set(this.zone.cards);
		}
		transferTo(target, cards, position = POSITION_TOP) {
			const selected = new Set(cards);
			this.members = [...new Set([...this.cards, ...this.candidateCards])].filter((card) => !selected.has(card));
			const targetCards = target.cards.filter((card) => !selected.has(card));
			const candidates = target.candidateCards.filter((card) => !selected.has(card));
			const inserted = insertCardsAtProtocolPosition(targetCards, cards, position);
			if (!inserted) targetCards.push(...cards);
			target.members = [...new Set([...targetCards, ...candidates])];
			return inserted;
		}
		replaceCard(previous, next) {
			this.members = this.members.map((card) => card === previous ? next : card);
		}
		completeMove() {
			this.members = [...new Set([...this.cards, ...this.candidateCards])];
		}
		clear() {
			this.members = [];
			this.pendingSnapshot = null;
		}
	};
	var ExchangeZone = class extends Zone {
		exchangeBatches = new Map();
		constructor(room) {
			super("exchange", room);
		}
		getExchangeBatch(key) {
			if (this.zoneID !== "exchange") throw new Error("命名交换批次只能属于 exchange 区");
			let batch = this.exchangeBatches.get(key);
			if (!batch) {
				batch = new ExchangeBatch(key, this);
				this.exchangeBatches.set(key, batch);
			}
			return batch;
		}
		deleteExchangeBatch(key) {
			this.exchangeBatches.get(key)?.clear();
			this.exchangeBatches.delete(key);
		}
		completeExchangeMove() {
			this.exchangeBatches.forEach((batch) => batch.completeMove());
		}
		replaceReferences(previous, next) {
			this.exchangeBatches.forEach((batch) => batch.replaceCard(previous, next));
		}
		clear() {
			this.exchangeBatches.forEach((batch) => batch.clear());
			this.exchangeBatches.clear();
			super.clear();
		}
	};
	var Card = class extends BaseCard {
		popupSpaceID = null;
		_locationCandidates = Object.freeze([]);
		_locationCandidateKeys = new Set();
		seatsCache = null;
		seatsCacheOwner = null;
		seatsCacheLocation = null;
		possibleLocationSnapshot = null;
		constructor(id, room) {
			super(id);
			this.room = room;
			this.entityID = id > 0 ? id : room.allocateAnonymousEntityID();
			if (this.isAnonymous) this.id = this.entityID;
			this.location = "pile";
			this.subZone = null;
			this.isKnown = false;
			this.spellID = null;
			this.turn = 0;
			this.round = 0;
			this.phase = 0;
			this.owner = null;
			this.suspended = false;
		}
		get hasRealIdentity() {
			return this.id > 0;
		}
		get isAnonymous() {
			return !this.hasRealIdentity;
		}
		materializeIdentity(cardID) {
			if (this.hasRealIdentity || cardID <= 0) return;
			this.setCardInfo(cardID);
			this.entityID = cardID;
		}
		get resolvedSeat() {
			if (this.location !== "player") return null;
			const seats = this.seats;
			return seats.size === 1 ? seats.values().next().value ?? null : null;
		}
		get locationCandidates() {
			return this._locationCandidates;
		}
		storeLocationCandidates(candidates) {
			this.seatsCache = null;
			this._locationCandidates = Object.freeze(candidates.map((candidate) => Object.freeze(candidate)));
			this._locationCandidateKeys = new Set(this._locationCandidates.map((candidate) => createLocationCandidateKey(candidate)));
		}
		get seats() {
			if (this.seatsCache && this.seatsCacheOwner === this.owner && this.seatsCacheLocation === this.location) return this.seatsCache;
			const candidateSeats = projectSeatsFromLocationCandidates(this.locationCandidates);
			this.seatsCache = candidateSeats.size > 0 ? candidateSeats : new Set(this.location === "player" && this.owner !== null ? [this.owner] : []);
			this.seatsCacheOwner = this.owner;
			this.seatsCacheLocation = this.location;
			return this.seatsCache;
		}
		get publicCandidates() {
			return getPublicLocationCandidates(this.locationCandidates).map((candidate) => toPublicCandidate(candidate, (zone, position, count) => getPublicCandidateLabel(zone, position, count) ?? null)).filter((candidate) => Boolean(candidate));
		}
		syncTimestamp() {
			const timestamp = this.room.getCurrentTimestamp();
			this.turn = timestamp.turn ?? 0;
			this.round = timestamp.round ?? 0;
			this.phase = timestamp.phase ?? 0;
		}
		confirmKnown() {
			if (!this.isKnown) {
				this.isKnown = true;
				this.room.notifyCardChanged(this, { type: "card-known-confirmed" });
			}
			this.syncTimestamp();
		}
		syncOwnerFromSeats(reason = "syncOwnerFromSeats", change = {}) {
			const previousOwner = change.previousOwner ?? this.owner;
			const previousResolvedSeat = change.previousResolvedSeat !== void 0 ? change.previousResolvedSeat : previousOwner;
			const currentSeats = change.nextSeats ?? this.seats;
			const previousSeats = change.previousSeats ?? currentSeats;
			const previousSeatSize = change.previousSeatSize ?? previousSeats.size;
			const seatsChanged = change.seatsChanged === true;
			const nextResolvedSeat = change.nextResolvedSeat !== void 0 ? change.nextResolvedSeat : this.location === "player" && currentSeats.size === 1 ? currentSeats.values().next().value ?? null : null;
			const nextOwner = nextResolvedSeat;
			const ownerChanged = previousOwner !== nextOwner;
			const resolvedSeatChanged = previousResolvedSeat !== nextResolvedSeat;
			this.owner = nextOwner;
			if (seatsChanged || ownerChanged || resolvedSeatChanged) {
				this.room.notifyCardChanged(this, {
					type: "card-seats-changed",
					reason,
					previousResolvedSeat,
					nextResolvedSeat,
					previousSeatSize,
					nextSeatSize: currentSeats.size,
					previousSeats: Array.from(previousSeats),
					previousOwner,
					nextOwner
				});
				return true;
			}
			return false;
		}
		setSeats(nextSeats, reason = "setSeats") {
			const normalizedSeats = toSeatSet(nextSeats);
			const previousSeats = this.seats;
			const seatsChanged = previousSeats.size !== normalizedSeats.size || Array.from(normalizedSeats).some((seat) => !previousSeats.has(seat));
			if (getPlayerLocationCandidates(this.locationCandidates).length > 0) {
				const filteredCandidates = this.locationCandidates.filter((candidate) => candidate.type !== "player" || normalizedSeats.has(candidate.seatID));
				return this.setLocationCandidates(filteredCandidates, reason);
			}
			if (this.location === "player" && normalizedSeats.size > 1) {
				const subZone = this.subZone ?? "hand";
				const spellID = subZone === "mark" ? this.spellID : null;
				const nextLocationCandidates = Array.from(normalizedSeats).map((seatID) => fromSubZoneCandidate({
					seatID,
					subZone,
					spellID
				})).filter((candidate) => Boolean(candidate));
				return this.setLocationCandidates([...this.locationCandidates, ...nextLocationCandidates], reason);
			}
			return this.syncOwnerFromSeats(reason, {
				previousSeats,
				nextResolvedSeat: this.location === "player" && normalizedSeats.size === 1 ? normalizedSeats.values().next().value ?? null : null,
				nextSeats: normalizedSeats,
				seatsChanged
			});
		}
		addSeat(seat, reason = "addSeat") {
			const normalizedSeats = toSeatSet(seat);
			if (normalizedSeats.size === 0) return false;
			if (this.hasLocationCandidates()) {
				const templates = this.getSeatExpansionTemplates(getPlayerLocationCandidates(this.locationCandidates));
				const nextCandidates = this.locationCandidates.slice();
				let changed = false;
				normalizedSeats.forEach((seatID) => {
					templates.forEach((template) => {
						const candidate = {
							type: "player",
							seatID,
							subZone: template.subZone,
							spellID: template.spellID
						};
						const key = createLocationCandidateKey(candidate);
						if (!key || this.hasLocationCandidate(key)) return;
						nextCandidates.push(candidate);
						changed = true;
					});
				});
				if (!changed) return false;
				return this.setLocationCandidates(nextCandidates, reason);
			}
			const nextSeats = new Set(this.seats);
			normalizedSeats.forEach((seatID) => nextSeats.add(seatID));
			return this.setSeats(nextSeats, reason);
		}
		getSeatExpansionTemplates(playerCandidates) {
			if (playerCandidates.length === 0) {
				const subZone = this.subZone ?? "hand";
				return [{
					subZone,
					spellID: subZone === "mark" ? this.spellID : null
				}];
			}
			const handCandidates = playerCandidates.filter((candidate) => candidate.subZone === "hand");
			const sourceCandidates = handCandidates.length > 0 ? handCandidates : playerCandidates;
			const templates = new Map();
			sourceCandidates.forEach((candidate) => {
				const spellID = candidate.subZone === "mark" ? candidate.spellID : null;
				const key = `${candidate.subZone}:${spellID ?? ""}`;
				if (!templates.has(key)) templates.set(key, {
					subZone: candidate.subZone,
					spellID
				});
			});
			return Array.from(templates.values());
		}
		clearSeats(reason = "clearSeats") {
			return this.setSeats([], reason);
		}
		hasLocationCandidates() {
			return this.locationCandidates.length > 0;
		}
		hasLocationCandidate(candidate) {
			const key = typeof candidate === "string" ? candidate : createLocationCandidateKey(candidate);
			if (!key) return false;
			return this._locationCandidateKeys.has(key);
		}
		areLocationCandidatesCoveredBy(keys) {
			for (const key of this._locationCandidateKeys) if (!keys.has(key)) return false;
			return true;
		}
		assignLocationState({ location, popupSpaceID = null, subZone = null, spellID = null, suspended = false, clearPublicZones = false, timestamp = "current" }) {
			const statusChanged = this.location !== location || this.subZone !== subZone || this.suspended !== suspended;
			if (clearPublicZones) this.room.clearCardsFromPublicZones([this]);
			this.location = location;
			this.popupSpaceID = popupSpaceID;
			this.subZone = subZone;
			this.spellID = spellID;
			this.suspended = suspended;
			if (timestamp === "reset") {
				this.turn = 0;
				this.round = 0;
				this.phase = 0;
			} else this.syncTimestamp();
			if (statusChanged) this.room.notifyCardStatusChanged(this);
		}
		reconcileLocationStateFromCandidates(reason, previousSeats) {
			const playerCandidates = getPlayerLocationCandidates(this.locationCandidates);
			const hasPublicCandidate = this.locationCandidates.some((candidate) => candidate.type === "public");
			const hasContainerCandidate = this.locationCandidates.some((candidate) => candidate.type === "container");
			const popupCandidate = this.locationCandidates.find((candidate) => candidate.type === "popup");
			const hasExchangeBatchCandidate = this.locationCandidates.some((candidate) => candidate.type === "outside" && candidate.zone === "exchange" && Boolean(candidate.batchID));
			const previousLocation = this.location;
			let changed = false;
			if (playerCandidates.length > 0 || hasContainerCandidate) {
				this.assignLocationState({
					location: "player",
					subZone: this.subZone,
					spellID: this.spellID,
					suspended: this.suspended,
					clearPublicZones: playerCandidates.length > 0 || !hasPublicCandidate
				});
				changed = previousLocation !== this.location;
			} else if (popupCandidate) {
				this.assignLocationState({
					location: "popup",
					popupSpaceID: popupCandidate.spaceID,
					suspended: this.suspended,
					clearPublicZones: !hasPublicCandidate
				});
				changed = previousLocation !== this.location;
			} else if (hasExchangeBatchCandidate) {
				this.assignLocationState({
					location: "exchange",
					suspended: this.suspended,
					clearPublicZones: !hasPublicCandidate
				});
				changed = previousLocation !== this.location;
			}
			const nextSeats = projectSeatsFromLocationCandidates(this.locationCandidates);
			changed = this.syncOwnerFromSeats(reason, {
				previousSeats,
				nextSeats,
				nextResolvedSeat: this.location === "player" && nextSeats.size === 1 ? nextSeats.values().next().value ?? null : null,
				seatsChanged: previousSeats.size !== nextSeats.size || Array.from(previousSeats).some((seat) => !nextSeats.has(seat))
			}) || changed;
			return changed;
		}
		getPossibleLocations() {
			if (this.suspended || this.location === "suspended") return [];
			if (this.locationCandidates.length > 0) return this.locationCandidates;
			const snapshot = this.possibleLocationSnapshot;
			if (snapshot?.location === this.location && snapshot.owner === this.owner && snapshot.subZone === this.subZone && snapshot.spellID === this.spellID && snapshot.popupSpaceID === this.popupSpaceID) return snapshot.candidates;
			const candidate = this.location === "player" || this.location === "popup" ? this.getResolvedLocationCandidates()[0] : normalizeLocationCandidate({
				type: "public",
				zone: this.location
			});
			const candidates = Object.freeze(candidate ? [Object.freeze(candidate)] : []);
			this.possibleLocationSnapshot = {
				location: this.location,
				owner: this.owner,
				subZone: this.subZone,
				spellID: this.spellID,
				popupSpaceID: this.popupSpaceID,
				candidates
			};
			return candidates;
		}
		getResolvedLocationCandidates() {
			if (this.location === "popup" && this.popupSpaceID !== null) return [{
				type: "popup",
				spaceID: this.popupSpaceID
			}];
			if (this.location !== "player" || this.owner === null) return [];
			const candidate = fromSubZoneCandidate({
				seatID: this.owner,
				subZone: this.subZone ?? "hand",
				spellID: this.subZone === "mark" ? this.spellID : null
			});
			return candidate ? [candidate] : [];
		}
		setLocationCandidates(candidates = [], reason = "setLocationCandidates") {
			return this.room.dirtyCardLog.batch(() => this.updateLocationCandidates(candidates, reason));
		}
		updateLocationCandidates(candidates, reason) {
			const uniqueCandidates = new Map();
			candidates.forEach((candidate) => {
				const normalized = normalizeLocationCandidate(candidate);
				if (!normalized) return;
				Object.freeze(normalized);
				uniqueCandidates.set(createLocationCandidateKey(normalized), normalized);
			});
			if (uniqueCandidates.size === 1) {
				const result = uniqueCandidates.values().next();
				if (result.done === false) {
					const candidate = result.value;
					if (candidate.type === "player" || candidate.type === "popup") return this.resolveLocationCandidate(candidate, reason);
				}
			}
			if (uniqueCandidates.size === this._locationCandidateKeys.size && Array.from(uniqueCandidates.keys()).every((key) => this._locationCandidateKeys.has(key))) return false;
			const previousSeats = this.seats;
			this.storeLocationCandidates(Array.from(uniqueCandidates.values()));
			this.reconcileLocationStateFromCandidates(reason, previousSeats);
			this.room.notifyCardChanged(this, {
				type: "card-location-candidates-changed",
				reason,
				candidates: this.locationCandidates,
				previousSeats: Array.from(previousSeats)
			});
			return true;
		}
		removeLocationCandidate(candidate, reason = "removeLocationCandidate") {
			const key = typeof candidate === "string" ? candidate : createLocationCandidateKey(candidate);
			if (!key || !this.hasLocationCandidate(key)) return false;
			const nextCandidates = this.locationCandidates.filter((item) => createLocationCandidateKey(item) !== key);
			const [remainingCandidate] = nextCandidates;
			if (nextCandidates.length === 1 && remainingCandidate.type === "player") return this.resolveLocationCandidate(remainingCandidate, `${reason}:singleRemaining`);
			return this.setLocationCandidates(nextCandidates, reason);
		}
		resolveLocationCandidate(candidate, reason = "resolveLocationCandidate") {
			const normalized = normalizeLocationCandidate(candidate);
			if (!normalized) return false;
			if (normalized.type === "public") {
				this.moveToPublicZone(normalized.zone);
				return true;
			}
			if (normalized.type !== "player" && normalized.type !== "popup") return false;
			const previousSubZone = this.subZone;
			const previousSpellID = this.spellID;
			const previousLocation = this.location;
			const hadCandidates = this.hasLocationCandidates();
			const previousPopupSpaceID = this.popupSpaceID;
			const previousSeats = this.seats;
			this.assignLocationState({
				location: normalized.type === "popup" ? "popup" : "player",
				popupSpaceID: normalized.type === "popup" ? normalized.spaceID : null,
				subZone: normalized.type === "popup" ? null : normalized.subZone,
				spellID: normalized.type === "popup" ? null : normalized.spellID,
				clearPublicZones: true
			});
			this.storeLocationCandidates([]);
			const nextSeats = new Set(normalized.type === "player" ? [normalized.seatID] : []);
			const seatsChanged = this.syncOwnerFromSeats(`${reason}:seat`, {
				previousSeats,
				nextSeats,
				nextResolvedSeat: normalized.type === "player" ? normalized.seatID : null,
				seatsChanged: previousSeats.size !== nextSeats.size || Array.from(previousSeats).some((seat) => !nextSeats.has(seat))
			});
			const changed = hadCandidates || previousLocation !== this.location || previousSubZone !== this.subZone || previousSpellID !== this.spellID || previousPopupSpaceID !== this.popupSpaceID || seatsChanged;
			if (changed) this.room.notifyCardChanged(this, {
				type: "card-location-resolved",
				reason,
				candidate: normalized,
				previousSeats: Array.from(previousSeats)
			});
			return changed;
		}
		bindCandidates(seats, subZone = "hand", spellID = null, options = {}) {
			this.room.dirtyCardLog.batch(() => this.applyBindCandidates(seats, subZone, spellID, options));
		}
		applyBindCandidates(seats, subZone, spellID, options) {
			const { known = false } = options;
			const previousSeats = this.seats;
			this.assignLocationState({
				location: "player",
				subZone,
				spellID
			});
			this.storeLocationCandidates([]);
			if (known) this.confirmKnown();
			this.setSeats(seats, "bindCandidates");
			this.room.notifyCardChanged(this, {
				type: "card-bound",
				subZone,
				spellID,
				previousSeats: Array.from(previousSeats)
			});
		}
		bindTo(seats, subZone = "hand", spellID = null, options = {}) {
			this.bindCandidates(seats, subZone, spellID, {
				known: true,
				...options
			});
		}
		moveToPublicZone(destination) {
			const previous = this.capturePublicMigrationSnapshot();
			const seatsChanged = this.clearSeats(`moveToPublicZone:${destination}`);
			this.assignLocationState({ location: destination });
			this.storeLocationCandidates([]);
			if (destination === "exile" || destination === "outside") this.isKnown = false;
			this.notifyLeftPlayerZoneIfSilent(!seatsChanged, previous, {
				type: "card-moved-to-public-zone",
				destination
			});
		}
		addPublicCandidate(candidate) {
			const normalized = {
				zone: candidate.zone,
				label: candidate.label,
				position: candidate.position,
				count: candidate.count
			};
			const baseCandidates = this.locationCandidates.length > 0 ? this.locationCandidates : this.getResolvedLocationCandidates();
			return this.setLocationCandidates([...baseCandidates, fromPublicCandidate(normalized)].filter((candidate) => candidate !== null), "addPublicCandidate");
		}
		removePublicCandidates(predicate) {
			if (!this.locationCandidates.some((candidate) => candidate.type === "public")) return false;
			const nextCandidates = this.locationCandidates.filter((candidate) => {
				if (candidate.type !== "public") return true;
				const publicCandidate = toPublicCandidate(candidate, (zone, position, count) => getPublicCandidateLabel(zone, position, count) ?? null);
				return publicCandidate === null || !predicate(publicCandidate);
			});
			return this.setLocationCandidates(nextCandidates, "removePublicCandidates");
		}
		suspend(reason) {
			if (this.suspended) return false;
			const previousSeats = this.seats;
			const previousOwner = this.owner;
			this.storeLocationCandidates([]);
			this.assignLocationState({
				location: "suspended",
				suspended: true,
				clearPublicZones: true
			});
			this.syncOwnerFromSeats(`suspend:${reason}`, { previousSeats });
			this.room.notifyCardChanged(this, {
				type: "card-suspended",
				reason,
				previousOwner,
				previousSeats: Array.from(previousSeats)
			});
			return true;
		}
		resume() {
			if (!this.suspended) return false;
			this.assignLocationState({ location: this.location });
			this.room.notifyCardChanged(this, { type: "card-resumed" });
			return true;
		}
		reset() {
			const previous = this.capturePublicMigrationSnapshot();
			const seatsChanged = this.clearSeats("reset");
			this.assignLocationState({
				location: "pile",
				timestamp: "reset"
			});
			this.isKnown = false;
			this.storeLocationCandidates([]);
			this.notifyLeftPlayerZoneIfSilent(!seatsChanged, previous, { type: "card-reset" });
		}
		capturePublicMigrationSnapshot() {
			return {
				location: this.location,
				subZone: this.subZone,
				spellID: this.spellID,
				candidateCount: this.locationCandidates.length,
				suspended: this.suspended
			};
		}
		notifyLeftPlayerZoneIfSilent(silent, previous, detail) {
			if (!silent) return;
			if (!(previous.location === "player" || previous.location === "popup" || previous.subZone !== null || previous.spellID !== null || previous.candidateCount > 0 || previous.suspended !== this.suspended)) return;
			this.room.notifyCardChanged(this, {
				...detail,
				previousLocation: previous.location,
				previousSubZone: previous.subZone,
				previousSpellID: previous.spellID
			});
		}
	};
	function getConstraintSlotState(cards, location, range, key = createLocationCandidateKey(location)) {
		const exactCards = [];
		const candidateCards = [];
		for (const card of cards) {
			if (card.suspended) continue;
			if (card.hasLocationCandidates()) {
				if (card.hasLocationCandidate(key)) if (card.locationCandidates.length === 1) exactCards.push(card);
				else candidateCards.push(card);
				continue;
			}
			if (card.getPossibleLocations().some((candidate) => createLocationCandidateKey(candidate) === key)) exactCards.push(card);
		}
		return {
			location,
			range,
			exactCards,
			candidateCards,
			remainingMin: Math.max(0, range.min - exactCards.length),
			remainingMax: Math.max(0, range.max - exactCards.length)
		};
	}
	function collectConstraintHandSlots(groups) {
		const slots = [];
		for (const group of groups) group.expectedSlotsByLocation.forEach((count, key) => {
			const location = group.getExpectedLocation(key);
			if (location?.type !== "player" || location.subZone !== "hand") return;
			slots.push({
				...getConstraintSlotState(group.cards, location, count, key),
				group
			});
		});
		return slots;
	}
	function collectHandSlotCardsBySeat(cards, seatIDs) {
		const cardsBySeat = new Map();
		for (const seatID of seatIDs) cardsBySeat.set(Number(seatID), {
			knownCards: [],
			candidateCards: [],
			exactHiddenCards: []
		});
		for (const card of cards) {
			if (card.location !== "player" || card.suspended) continue;
			if (!card.isKnown) {
				if (!card.hasLocationCandidates() && card.subZone === "hand" && card.owner !== null) cardsBySeat.get(card.owner)?.exactHiddenCards.push(card);
				continue;
			}
			const locations = card.getPossibleLocations();
			if (locations.length === 1) {
				const location = locations[0];
				if (location.type === "player" && location.subZone === "hand") cardsBySeat.get(location.seatID)?.knownCards.push(card);
				continue;
			}
			if (locations.length === 0) continue;
			const candidateSeats = new Set();
			for (const location of locations) {
				if (location.type !== "player" || location.subZone !== "hand") continue;
				if (candidateSeats.has(location.seatID)) continue;
				candidateSeats.add(location.seatID);
				cardsBySeat.get(location.seatID)?.candidateCards.push(card);
			}
		}
		return cardsBySeat;
	}
	var MAX_BUDGET_STATES = 1e4;
	var BUDGET_EXCEEDED = Symbol("handSlotBudgetExceeded");
	function computeHandSlotAllocation(room, seatIDs = room.players.keys(), playerCards) {
		const targetSeats = Array.from(seatIDs).filter((seatID) => room.players.has(seatID));
		const allocations = new Map();
		if (targetSeats.length === 0) return allocations;
		const cardsBySeat = collectHandSlotCardsBySeat(playerCards === void 0 ? room.refreshPlayerSnapshot() : room.playerSnapshot.getCardsForSeats(targetSeats), targetSeats);
		const slots = collectConstraintHandSlots(collectRelatedHandGroups(room, new Set(targetSeats)));
		const candidateCounts = new Map();
		const countKnownSlots = (seatID, cards) => {
			if (cards.length === 0) return 0;
			const key = `${seatID}:${cards.map((card) => card.entityID).sort((a, b) => a - b).join(",")}`;
			const cached = candidateCounts.get(key);
			if (cached !== void 0) return cached;
			const count = countCandidateHandSlots(slots, seatID, cards);
			candidateCounts.set(key, count);
			return count;
		};
		const hiddenCoverage = collectHiddenHandCoverage(slots, countKnownSlots);
		for (const seatID of targetSeats) {
			const player = room.players.get(seatID);
			const cards = cardsBySeat.get(seatID);
			const exactKnownCount = cards.knownCards.length;
			const exactHiddenCount = cards.exactHiddenCards.length;
			const candidateKnownUpperBound = countKnownSlots(seatID, cards.candidateCards);
			const detachedKnownCards = cards.knownCards.filter((card) => room.detachedKnownCards.has(card));
			const physicalCandidateCards = cards.candidateCards.filter((card) => !room.detachedKnownCards.has(card));
			const physicalCandidateUpperBound = physicalCandidateCards.length === cards.candidateCards.length ? candidateKnownUpperBound : countKnownSlots(seatID, physicalCandidateCards);
			const ambiguousHiddenCoveredCount = hiddenCoverage.coveredBySeat.get(seatID) ?? 0;
			const unknownCardCount = player.hasObservedHandCount ? Math.max(0, player.observedHandCount - exactKnownCount - candidateKnownUpperBound) : null;
			const canReconcileAnonymous = unknownCardCount !== null && !hiddenCoverage.unresolvedSeats.has(seatID) && (cards.candidateCards.length === 0 || candidateKnownUpperBound > 0);
			const physicalUnknownCount = player.hasObservedHandCount ? Math.max(0, player.observedHandCount - (exactKnownCount - detachedKnownCards.length) - physicalCandidateUpperBound) : null;
			const anonymousBalance = !canReconcileAnonymous ? null : physicalUnknownCount - exactHiddenCount - ambiguousHiddenCoveredCount;
			allocations.set(seatID, {
				exactKnownCount,
				exactHiddenCount,
				candidateKnownUpperBound,
				ambiguousHiddenCoveredCount,
				candidateKnownCards: cards.candidateCards,
				exactHiddenCards: cards.exactHiddenCards,
				detachedKnownCards,
				unknownCardCount,
				anonymousMissingCount: anonymousBalance === null ? null : Math.max(0, anonymousBalance),
				anonymousExcessCount: anonymousBalance === null ? null : Math.max(0, -anonymousBalance),
				canReconcileAnonymous
			});
		}
		return allocations;
	}
	function collectRelatedHandGroups(room, targetSeats) {
		const selected = new Set();
		const cards = new Set();
		const groups = [...room.constraintGroups.values()];
		for (const group of groups) {
			if (![...group.expectedSlotsByLocation.keys()].some((key) => {
				const location = group.getExpectedLocation(key);
				return location?.type === "player" && location.subZone === "hand" && targetSeats.has(location.seatID);
			})) continue;
			selected.add(group);
			group.cards.forEach((card) => cards.add(card));
		}
		let expanded = true;
		while (expanded) {
			expanded = false;
			for (const group of groups) {
				if (selected.has(group) || ![...group.cards].some((card) => cards.has(card))) continue;
				selected.add(group);
				group.cards.forEach((card) => cards.add(card));
				expanded = true;
			}
		}
		return groups.filter((group) => selected.has(group));
	}
	function countCandidateHandSlots(slots, seatID, candidateCards) {
		if (candidateCards.length === 0) return 0;
		const allowedCards = new Set(candidateCards);
		const budgets = [];
		for (const slot of slots) {
			if (slot.location.type !== "player" || slot.location.seatID !== seatID) continue;
			const cards = slot.candidateCards.filter((card) => allowedCards.has(card));
			if (cards.length === 0) continue;
			budgets.push({
				cards: new Set(cards),
				count: slot.remainingMax
			});
		}
		const remaining = new Set(budgets);
		let count = 0;
		while (remaining.size > 0) {
			const first = remaining.values().next().value;
			const component = [first];
			const cards = new Set(first.cards);
			remaining.delete(first);
			for (let index = 0; index < component.length; index += 1) for (const budget of remaining) {
				if (!haveCardOverlap(budget.cards, cards)) continue;
				component.push(budget);
				budget.cards.forEach((card) => cards.add(card));
				remaining.delete(budget);
			}
			count += countBudgetComponent(component, cards);
		}
		return count;
	}
	function countBudgetComponent(budgets, cards) {
		const uniqueBudgets = new Map();
		for (const budget of budgets) {
			if (budget.count >= budget.cards.size) continue;
			const key = Array.from(budget.cards, (card) => card.entityID).sort((a, b) => a - b).join(",");
			const previous = uniqueBudgets.get(key);
			if (!previous || budget.count < previous.count) uniqueBudgets.set(key, budget);
		}
		const constraints = Array.from(uniqueBudgets.entries()).sort(([left], [right]) => left.localeCompare(right)).map(([, budget]) => budget);
		if (constraints.length === 0) return cards.size;
		if (constraints.length === 1) return cards.size - constraints[0].cards.size + constraints[0].count;
		const conservativeUpperBound = Math.min(...constraints.map((budget) => cards.size - budget.cards.size + budget.count));
		const useIntegerPatterns = constraints.length <= 30;
		const buckets = new Map();
		for (const card of cards) {
			const indices = [];
			let mask = 0;
			for (let index = 0; index < constraints.length; index += 1) {
				if (!constraints[index].cards.has(card)) continue;
				indices.push(index);
				if (useIntegerPatterns) mask |= 1 << index;
			}
			const key = useIntegerPatterns ? mask : indices.join(",");
			const bucket = buckets.get(key);
			if (bucket) bucket.count += 1;
			else buckets.set(key, {
				indices,
				count: 1
			});
		}
		const patterns = Array.from(buckets.entries()).sort(([leftKey, left], [rightKey, right]) => right.indices.length - left.indices.length || (useIntegerPatterns ? leftKey - rightKey : String(leftKey).localeCompare(String(rightKey)))).map(([, bucket]) => bucket);
		const capacities = constraints.map((budget) => budget.count);
		const strides = [];
		let stateCount = 1;
		for (const capacity of capacities) {
			strides.push(stateCount);
			stateCount *= capacity + 1;
		}
		const useIntegerStates = Number.isSafeInteger(stateCount);
		const memoByIndex = Array.from({ length: patterns.length }, () => new Map());
		const suffixCounts = new Array(patterns.length + 1).fill(0);
		const suffixByConstraint = Array.from({ length: patterns.length + 1 }, () => new Array(constraints.length).fill(0));
		for (let index = patterns.length - 1; index >= 0; index -= 1) {
			suffixCounts[index] = suffixCounts[index + 1] + patterns[index].count;
			suffixByConstraint[index] = suffixByConstraint[index + 1].slice();
			patterns[index].indices.forEach((constraint) => {
				suffixByConstraint[index][constraint] += patterns[index].count;
			});
		}
		let exploredStates = 0;
		const solve = (index, state) => {
			if (index === patterns.length) return 0;
			const memo = memoByIndex[index];
			const key = useIntegerStates ? state : capacities.join(",");
			const cached = memo.get(key);
			if (cached !== void 0) return cached;
			if (exploredStates >= MAX_BUDGET_STATES) throw BUDGET_EXCEEDED;
			exploredStates += 1;
			let upper = suffixCounts[index];
			for (let constraint = 0; constraint < capacities.length; constraint += 1) upper = Math.min(upper, capacities[constraint] + suffixCounts[index] - suffixByConstraint[index][constraint]);
			const pattern = patterns[index];
			let maximum = pattern.count;
			let stateStep = 0;
			for (const constraint of pattern.indices) {
				maximum = Math.min(maximum, capacities[constraint]);
				if (useIntegerStates) stateStep += strides[constraint];
			}
			let best = 0;
			for (let used = maximum; used >= 0; used -= 1) {
				if (used + suffixCounts[index + 1] <= best) break;
				for (const constraint of pattern.indices) capacities[constraint] -= used;
				best = Math.max(best, used + solve(index + 1, state - used * stateStep));
				for (const constraint of pattern.indices) capacities[constraint] += used;
				if (best === upper) break;
			}
			memo.set(key, best);
			return best;
		};
		try {
			return solve(0, useIntegerStates ? stateCount - 1 : 0);
		} catch (error) {
			if (error !== BUDGET_EXCEEDED) throw error;
			return conservativeUpperBound;
		}
	}
	function collectHiddenHandCoverage(slots, countKnownSlots) {
		const packagesByGroup = new Map();
		const unresolvedSeats = new Set();
		for (const slot of slots) {
			if (slot.location.type !== "player") continue;
			const seatID = slot.location.seatID;
			if (slot.remainingMin !== slot.remainingMax && slot.candidateCards.some((card) => !card.isKnown)) unresolvedSeats.add(seatID);
			if (slot.remainingMin === 0) continue;
			const knownCount = countKnownSlots(seatID, slot.candidateCards.filter((card) => card.isKnown));
			const hiddenCards = slot.candidateCards.filter((card) => !card.isKnown);
			const count = Math.min(hiddenCards.length, Math.max(0, slot.remainingMin - knownCount));
			if (count === 0) continue;
			const coverage = packagesByGroup.get(slot.group) ?? {
				coverageBySeat: new Map(),
				hiddenCards: new Set(),
				hiddenCardsBySeat: new Map()
			};
			coverage.coverageBySeat.set(seatID, (coverage.coverageBySeat.get(seatID) ?? 0) + count);
			const seatCards = coverage.hiddenCardsBySeat.get(seatID) ?? new Set();
			hiddenCards.forEach((card) => {
				seatCards.add(card);
				coverage.hiddenCards.add(card);
			});
			coverage.hiddenCardsBySeat.set(seatID, seatCards);
			packagesByGroup.set(slot.group, coverage);
		}
		const coverageBySeat = new Map();
		collectCoverageComponents(Array.from(packagesByGroup.values())).forEach((component) => {
			if (addCoverageComponent(component, coverageBySeat)) return;
			component.forEach((coverage) => coverage.coverageBySeat.forEach((_, seatID) => {
				unresolvedSeats.add(seatID);
			}));
		});
		return {
			coveredBySeat: coverageBySeat,
			unresolvedSeats
		};
	}
	function haveCardOverlap(left, right) {
		const smaller = left.size <= right.size ? left : right;
		const larger = left.size <= right.size ? right : left;
		for (const card of smaller) if (larger.has(card)) return true;
		return false;
	}
	function collectCoverageComponents(packages) {
		const remaining = new Set(packages);
		const components = [];
		while (remaining.size > 0) {
			const first = remaining.values().next().value;
			const component = [];
			const queue = [first];
			remaining.delete(first);
			while (queue.length > 0) {
				const current = queue.pop();
				if (!current) continue;
				component.push(current);
				for (const candidate of remaining) {
					if (!haveCardOverlap(current.hiddenCards, candidate.hiddenCards)) continue;
					remaining.delete(candidate);
					queue.push(candidate);
				}
			}
			components.push(component);
		}
		return components;
	}
	function addCoverageComponent(component, coverageBySeat) {
		const requiredBySeat = new Map();
		const eligibleCardsBySeat = new Map();
		component.forEach((coveragePackage) => {
			coveragePackage.coverageBySeat.forEach((count, seatID) => {
				requiredBySeat.set(seatID, Math.max(requiredBySeat.get(seatID) ?? 0, count));
				const eligibleCards = eligibleCardsBySeat.get(seatID) ?? new Set();
				coveragePackage.hiddenCardsBySeat.get(seatID)?.forEach((card) => eligibleCards.add(card));
				eligibleCardsBySeat.set(seatID, eligibleCards);
			});
		});
		const slots = Array.from(requiredBySeat.entries()).flatMap(([seatID, count]) => Array.from({ length: count }, () => ({
			seatID,
			eligibleCards: eligibleCardsBySeat.get(seatID) ?? new Set()
		}))).sort((left, right) => left.eligibleCards.size - right.eligibleCards.size);
		const matchedSlotByCard = new Map();
		const matchSlot = (slotIndex, visitedCards) => {
			for (const card of slots[slotIndex].eligibleCards) {
				if (visitedCards.has(card)) continue;
				visitedCards.add(card);
				const previousSlotIndex = matchedSlotByCard.get(card);
				if (previousSlotIndex === void 0 || matchSlot(previousSlotIndex, visitedCards)) {
					matchedSlotByCard.set(card, slotIndex);
					return true;
				}
			}
			return false;
		};
		slots.forEach((_, slotIndex) => {
			matchSlot(slotIndex, new Set());
		});
		if (matchedSlotByCard.size < slots.length) return false;
		matchedSlotByCard.forEach((slotIndex) => {
			const seatID = slots[slotIndex].seatID;
			coverageBySeat.set(seatID, (coverageBySeat.get(seatID) ?? 0) + 1);
		});
		return true;
	}
	var Player = class {
		isShown = true;
		handCountDelta = 0;
		generals = [];
		figure = 0;
		constructor(seatID, room) {
			this.seatID = seatID;
			this.room = room;
			this.fixedViewId = void 0;
			this.hasObservedHandCount = false;
			this.observedHandCount = 0;
			this.unknownCardCount = 0;
			this.knownHandCards = [];
			this.candidateHandCards = [];
			this.equipCards = [];
			this.judgeCards = [];
			this.markCards = new Map();
		}
		syncObservedHandCount(count, options = {}) {
			this.hasObservedHandCount = true;
			this.observedHandCount = Math.max(0, Number(count) || 0);
			this.handCountDelta = 0;
			if (!options.deferRefresh) this.refreshUnknownCardCount();
		}
		invalidateObservedHandCount() {
			this.hasObservedHandCount = false;
			this.observedHandCount = 0;
			this.unknownCardCount = 0;
			this.handCountDelta = 0;
		}
		applyObservedHandCountDelta(delta) {
			if (this.room.trackingMode === "degraded" && !this.hasObservedHandCount) {
				this.handCountDelta += delta;
				return;
			}
			const nextCount = this.observedHandCount + delta;
			if (!this.hasObservedHandCount && nextCount < 0) return;
			this.syncObservedHandCount(nextCount);
		}
		refreshUnknownCardCount(allocation) {
			if (!this.hasObservedHandCount) return false;
			const nextUnknownCount = (allocation ?? getHandSlotAllocation(this)).unknownCardCount;
			const changed = this.unknownCardCount !== nextUnknownCount;
			this.unknownCardCount = nextUnknownCount;
			return changed;
		}
		get cards() {
			return this.room.cards.filter((card) => card.location === "player" && card.seats.has(this.seatID));
		}
		reset() {
			this.isShown = true;
			this.hasObservedHandCount = false;
			this.observedHandCount = 0;
			this.unknownCardCount = 0;
			this.handCountDelta = 0;
			this.fixedViewId = void 0;
			this.knownHandCards = [];
			this.candidateHandCards = [];
			this.equipCards = [];
			this.judgeCards = [];
			this.markCards.clear();
			this.generals.length = 0;
		}
	};
	function getHandSlotAllocation(player) {
		return computeHandSlotAllocation(player.room, [player.seatID]).get(player.seatID);
	}
	var PlayerSnapshot = class {
		room;
		cards = [];
		members = new Set();
		cardsBySeat = new Map();
		projectedSeats = new Map();
		cursor = null;
		constructor(room) {
			this.room = room;
		}
		reset() {
			this.cards = [];
			this.members.clear();
			this.cardsBySeat.clear();
			this.projectedSeats.clear();
			this.cursor = null;
		}
		rebuild() {
			const room = this.room;
			this.reset();
			room.trackedCards.forEach((card) => {
				if (card.location === "player") {
					this.cards.push(card);
					this.members.add(card);
					this.updateSeatProjection(card);
				}
			});
			this.cursor = room.dirtyCardLog.cursor;
			return this.cards;
		}
		refresh() {
			const changes = this.room.dirtyCardLog.consume(this.cursor);
			if (changes.overflowed) return this.rebuild();
			changes.cards.forEach((card) => {
				this.updateSeatProjection(card);
				const isPlayer = card.location === "player";
				const inSnapshot = this.members.has(card);
				if (isPlayer && !inSnapshot) {
					this.members.add(card);
					this.insertOrdered(card);
				} else if (!isPlayer && inSnapshot) {
					this.members.delete(card);
					const index = this.cards.indexOf(card);
					if (index >= 0) this.cards.splice(index, 1);
				}
			});
			this.cursor = changes.cursor;
			return this.cards;
		}
		insertOrdered(card) {
			const key = this.room.getCardOrder(card);
			let index = this.cards.length;
			while (index > 0 && this.room.getCardOrder(this.cards[index - 1]) > key) index -= 1;
			this.cards.splice(index, 0, card);
		}
		getCardsForSeats(seatIDs) {
			const cards = new Set();
			for (const seatID of seatIDs) this.cardsBySeat.get(seatID)?.forEach((card) => cards.add(card));
			return [...cards].sort((left, right) => this.room.getCardOrder(left) - this.room.getCardOrder(right));
		}
		updateSeatProjection(card) {
			this.projectedSeats.get(card)?.forEach((seatID) => this.cardsBySeat.get(seatID)?.delete(card));
			this.projectedSeats.delete(card);
			if (card.location !== "player") return;
			const seats = card.seats;
			this.projectedSeats.set(card, seats);
			seats.forEach((seatID) => {
				let cards = this.cardsBySeat.get(seatID);
				if (!cards) {
					cards = new Set();
					this.cardsBySeat.set(seatID, cards);
				}
				cards.add(card);
			});
		}
	};
	var DirtyCardLog = class {
		limit;
		buffer = [];
		sequence = 0;
		generation = 0;
		batchDepth = 0;
		pending = new Map();
		constructor(limit = 500) {
			this.limit = limit;
		}
		get events() {
			return this.buffer;
		}
		get seq() {
			return this.sequence;
		}
		get cursor() {
			return {
				seq: this.sequence,
				generation: this.generation
			};
		}
		isCurrent(cursor) {
			return cursor?.seq === this.sequence && cursor.generation === this.generation;
		}
		reset() {
			this.buffer = [];
			this.sequence = 0;
			this.generation += 1;
			this.pending.clear();
		}
		append(card, detail, statusOnly = false) {
			if (this.batchDepth === 0) {
				this.push({
					card,
					detail,
					statusOnly
				});
				return;
			}
			const previous = this.pending.get(card);
			this.pending.set(card, {
				card,
				statusOnly: statusOnly && (previous?.statusOnly ?? true),
				detail: previous ? mergeDetails(previous.detail, detail) : detail
			});
		}
		batch(operation) {
			this.batchDepth += 1;
			try {
				return operation();
			} finally {
				this.batchDepth -= 1;
				if (this.batchDepth === 0) {
					this.pending.forEach((event) => this.push(event));
					this.pending.clear();
				}
			}
		}
		consume(cursor) {
			const overflowed = cursor === null || cursor.generation !== this.generation || cursor.seq > this.sequence || cursor.seq < this.sequence && (this.buffer[0]?.seq ?? this.sequence + 1) > cursor.seq + 1;
			const events = [];
			const cards = new Set();
			const statusCards = new Set();
			if (!overflowed && cursor !== null && cursor.seq < this.sequence) {
				for (let index = this.buffer.length - 1; index >= 0; index -= 1) {
					const event = this.buffer[index];
					if (event.seq <= cursor.seq) break;
					events.push(event);
				}
				events.reverse();
				for (const event of events) {
					statusCards.add(event.card);
					if (!event.statusOnly) cards.add(event.card);
				}
			}
			return {
				cursor: this.cursor,
				events,
				cards,
				statusCards,
				overflowed
			};
		}
		push(event) {
			this.sequence += 1;
			this.buffer.push({
				...event,
				seq: this.sequence
			});
			if (this.buffer.length > this.limit) this.buffer.splice(0, this.buffer.length - this.limit);
		}
	};
	function mergeDetails(previous, next) {
		const previousSeats = new Set();
		for (const detail of [previous, next]) {
			if (Array.isArray(detail.previousSeats)) detail.previousSeats.forEach((seatID) => previousSeats.add(seatID));
			for (const key of [
				"previousOwner",
				"previousResolvedSeat",
				"nextOwner",
				"nextResolvedSeat"
			]) if (typeof detail[key] === "number") previousSeats.add(detail[key]);
		}
		return {
			...previous,
			...next,
			previousSeats: [...previousSeats]
		};
	}
	var MainHandProjection = class {
		room;
		cardIDs = null;
		listeners = new Set();
		constructor(room) {
			this.room = room;
		}
		get snapshot() {
			return this.cardIDs;
		}
		subscribe(listener) {
			this.listeners.add(listener);
			return () => this.listeners.delete(listener);
		}
		refresh() {
			const room = this.room;
			const next = room.isDeckReady && room.mySeatID !== void 0 ? (room.locationIndex.knownHandBySeat.get(room.mySeatID) ?? []).map((card) => card.id).filter((id) => id > 0) : null;
			if (next === null && this.cardIDs === null) return;
			if (next !== null && this.cardIDs !== null && next.length === this.cardIDs.length && next.every((id, index) => id === this.cardIDs[index])) return;
			this.cardIDs = next === null ? null : Object.freeze(next);
			this.listeners.forEach((listener) => listener());
		}
		reset() {
			if (this.cardIDs === null) return;
			this.cardIDs = null;
			this.listeners.forEach((listener) => listener());
		}
	};
	var RoomBase = class {
		seatIDs = [];
		size = 0;
		firstID = void 0;
		mySeatID = void 0;
		players = new Map();
		constructor(gameState) {
			this.game = gameState;
		}
		getCurrentTimestamp() {
			return {
				turn: this.game.turn ?? 0,
				round: this.game.round ?? 0,
				phase: this.game.phase ?? 0
			};
		}
		getPlayer(seatID) {
			return this.players.get(seatID);
		}
		setMySeatID(seatID) {
			this.mySeatID = seatID;
		}
		setFirstHand(firstID) {
			this.firstID = firstID;
			this.updateFixedViewIds();
		}
		updateFixedViewIds() {
			this.players.forEach((player) => {
				const viewId = this.getFixedViewId(player.seatID);
				player.fixedViewId = viewId !== void 0 ? viewId + 1 : void 0;
			});
		}
		getDisplayID(seatID) {
			return this.getPlayer(seatID)?.fixedViewId;
		}
		formatSeatPrefix(seatID) {
			const displayID = this.getDisplayID(seatID);
			return displayID !== void 0 ? `${displayID}号位` : `座位${seatID}`;
		}
		getFixedViewId(seatID) {
			const shownSeatIDs = this.seatIDs.filter((id) => this.getPlayer(id)?.isShown);
			const targetIndex = shownSeatIDs.indexOf(seatID);
			if (targetIndex < 0) return void 0;
			const firstSeat = this.firstID ?? shownSeatIDs[0];
			const originIndex = shownSeatIDs.indexOf(firstSeat);
			if (originIndex < 0) return void 0;
			return (targetIndex - originIndex + shownSeatIDs.length) % shownSeatIDs.length;
		}
		readSkillState(stateKey) {
			if (!isCurrentGameRoom(this)) return void 0;
			return this.game.readState("tracker", stateKey);
		}
		ensureSkillState(stateKey, createState) {
			if (!isCurrentGameRoom(this)) return createState();
			return this.game.ensureState("tracker", stateKey, createState);
		}
		setSkillState(stateKey, state) {
			if (!isCurrentGameRoom(this)) return;
			this.game.setState("tracker", stateKey, state);
		}
		deleteSkillState(stateKey) {
			if (!isCurrentGameRoom(this)) return;
			this.game.deleteState("tracker", stateKey);
		}
	};
	function isCurrentGameRoom(room) {
		return Object.is(room.game.room, room);
	}
	var ConstraintGroup = class {
		expectedLocations = new WeakMap();
		constructor(options = {}) {
			const { id, cards = [], candidateSeats = [], known = false, sourceEvent = null } = options;
			this.id = id;
			this.cards = new Set(cards);
			this.candidateSeats = new Set(candidateSeats);
			this.expectedSlotsByLocation = this.normalizeExpectedLocationSlots(options.expectedSlotsByLocation ?? new Map());
			this.known = known;
			this.sourceEvent = sourceEvent;
		}
		normalizeExpectedLocationSlots(expectedSlotsByLocation) {
			const entries = expectedSlotsByLocation instanceof Map ? Array.from(expectedSlotsByLocation.entries()) : Object.entries(expectedSlotsByLocation ?? {});
			const slots = new Map();
			const locations = new Map();
			for (const [candidate, count] of entries) {
				const location = typeof candidate === "string" ? parseLocationCandidateKey(candidate) : normalizeLocationCandidate(candidate);
				if (location?.type === "public") location.label = null;
				const key = createLocationCandidateKey(location ? Object.freeze(location) : null);
				const range = typeof count === "number" ? {
					min: count,
					max: count
				} : count;
				if (!Number.isSafeInteger(range.min) || !Number.isSafeInteger(range.max) || range.min < 0 || range.max < range.min) throw new RangeError("位置名额必须为安全整数且满足 0 <= min <= max");
				if (!key) continue;
				slots.set(key, {
					min: range.min,
					max: range.max
				});
				locations.set(key, location);
			}
			this.expectedLocations.set(slots, locations);
			return slots;
		}
		addCards(cards) {
			(Array.isArray(cards) ? cards : [cards]).forEach((card) => {
				if (card) this.cards.add(card);
			});
		}
		getExpectedLocation(key) {
			let locations = this.expectedLocations.get(this.expectedSlotsByLocation);
			if (!locations) {
				locations = new Map();
				this.expectedLocations.set(this.expectedSlotsByLocation, locations);
			}
			const cached = locations.get(key);
			if (cached !== void 0) return cached;
			const location = parseLocationCandidateKey(key);
			locations.set(key, location ? Object.freeze(location) : null);
			return location;
		}
		apply() {
			let changed = false;
			this.cards.forEach((card) => {
				if (this.known && !card.isKnown) {
					card.confirmKnown();
					changed = true;
				}
			});
			return changed;
		}
		resolve() {
			let changed = this.apply();
			const ownerSyncedCards = new Set();
			const slotEntries = this.expectedSlotsByLocation;
			slotEntries.forEach((expectedCount, key) => {
				const location = this.getExpectedLocation(key);
				if (!location) return;
				const { candidateCards, remainingMin, remainingMax } = getConstraintSlotState(this.cards, location, expectedCount, key);
				if (remainingMax === 0) {
					candidateCards.forEach((card) => {
						changed = card.removeLocationCandidate(key, "constraintGroup:expectedLocation") || changed;
						ownerSyncedCards.add(card);
					});
					return;
				}
				if (candidateCards.length > remainingMin) return;
				if (!candidateCards.every((card) => card.areLocationCandidatesCoveredBy(slotEntries))) return;
				candidateCards.forEach((card) => {
					changed = (location.type === "player" || location.type === "popup" ? card.resolveLocationCandidate(location, "constraintGroup:expectedLocation") : card.setLocationCandidates([location], "constraintGroup:expectedLocation")) || changed;
					ownerSyncedCards.add(card);
				});
			});
			this.cards.forEach((card) => {
				if (card.location === "player" && !ownerSyncedCards.has(card)) changed = card.syncOwnerFromSeats("constraintGroup:resolveOwner") || changed;
			});
			return changed;
		}
	};
	function areNumberSetsEqual(left, right) {
		if (left.size !== right.size) return false;
		for (const value of left) if (!right.has(value)) return false;
		return true;
	}
	function areSlotMapsEqual(left, right) {
		if (left.size !== right.size) return false;
		for (const [key, value] of left) {
			const other = right.get(key);
			if (!other || other.min !== value.min || other.max !== value.max) return false;
		}
		return true;
	}
	function areSourceEventsEqual(left, right) {
		if (left === right) return true;
		if (left === null || left === void 0 || right === null || right === void 0) return left === right;
		if (typeof left === "string" || typeof right === "string") return left === right;
		return left.type === right.type && left.label === right.label;
	}
	var RoomConstraints = class {
		touchedSeats = null;
		constructor(room) {
			this.room = room;
		}
		recordTouchedSeats(card, event) {
			const touchedSeats = this.touchedSeats;
			if (!touchedSeats) return;
			card.seats.forEach((seatID) => touchedSeats.add(seatID));
			if (Array.isArray(event.previousSeats)) event.previousSeats.forEach((seatID) => touchedSeats.add(seatID));
			for (const key of [
				"previousOwner",
				"nextOwner",
				"previousResolvedSeat",
				"nextResolvedSeat"
			]) if (typeof event[key] === "number") touchedSeats.add(event[key]);
		}
		resolveConstraints(diagnostics) {
			const room = this.room;
			let changed = true;
			let limit = 100;
			let overbroadKnownCards = [];
			const handAllocations = new Map();
			let playerCards = room.refreshPlayerSnapshot();
			let playerSnapshotSeq = room.dirtyCardSeq;
			const pendingAllocationTouchedSeats = new Set();
			const observedSeatIDs = Array.from(room.players.values()).filter((player) => player.hasObservedHandCount).map((player) => player.seatID);
			let rounds = 0;
			try {
				while (changed && limit-- > 0) {
					changed = false;
					overbroadKnownCards = [];
					this.touchedSeats = pendingAllocationTouchedSeats;
					rounds += 1;
					for (const card of playerCards) {
						changed = card.syncOwnerFromSeats("room:resolveOwner") || changed;
						if (room.identity.isOverbroadKnownCard(card)) overbroadKnownCards.push(card);
					}
					for (const group of room.constraintGroups.values()) changed = group.resolve() || changed;
					if (playerSnapshotSeq !== room.dirtyCardSeq) {
						playerCards = room.refreshPlayerSnapshot();
						playerSnapshotSeq = room.dirtyCardSeq;
					}
					const affectedSeatIDs = this.collectAffectedHandAllocationSeats(observedSeatIDs, rounds === 1 ? null : pendingAllocationTouchedSeats);
					const affectedSeats = new Set(affectedSeatIDs);
					computeHandSlotAllocation(room, affectedSeatIDs, playerCards).forEach((allocation, seatID) => {
						handAllocations.set(seatID, allocation);
					});
					pendingAllocationTouchedSeats.clear();
					const allocationSeq = room.dirtyCardSeq;
					for (const [seatID, player] of room.players.entries()) {
						if (!affectedSeats.has(seatID)) continue;
						const allocation = handAllocations.get(seatID);
						changed = player.refreshUnknownCardCount(allocation) || changed;
						const lockedKnownCount = allocation.exactKnownCount;
						if (player.hasObservedHandCount && player.observedHandCount - lockedKnownCount <= 0) for (const card of allocation.candidateKnownCards) card.locationCandidates.filter((candidate) => candidate.type === "player" && candidate.seatID === seatID && candidate.subZone === "hand").forEach((candidate) => {
							changed = card.removeLocationCandidate(candidate, "room:unknownQuotaExclusion") || changed;
						});
					}
					const anonymousHandChanges = room.dirtyCardSeq === allocationSeq ? this.reconcileAnonymousHandCards(handAllocations) : {
						created: [],
						released: []
					};
					if (anonymousHandChanges.created.length > 0 || anonymousHandChanges.released.length > 0) changed = true;
					if (changed && playerSnapshotSeq !== room.dirtyCardSeq) {
						playerCards = room.refreshPlayerSnapshot();
						playerSnapshotSeq = room.dirtyCardSeq;
					}
				}
			} finally {
				this.touchedSeats = null;
			}
			room.lastResolveRounds = rounds;
			if (rounds > room.maxResolveRounds) room.maxResolveRounds = rounds;
			if (changed) room.identity.suspendOverbroadKnownCards();
			else room.identity.suspendOverbroadKnownCards(overbroadKnownCards);
			const affectedSeats = new Set();
			room.locationIndex.applyDirtyCardEvents(room, {
				dirtyPublicZones: room.dirtyPublicZones,
				affectedSeats
			});
			room.dirtyPublicZones.clear();
			syncPlayerViewGroups(this.room, affectedSeats);
			const constraintGroups = Array.from(room.constraintGroups.values());
			const walkedIncremental = room.ambiguousKnownIndex.applyDirtyCardEvents(constraintGroups);
			if (room.constraintGroupsDirty) {
				if (walkedIncremental) room.ambiguousKnownIndex.refreshGroupDescriptions(constraintGroups);
				room.constraintGroupsDirty = false;
			}
			room.counter.update();
			room.mainHand.refresh();
		}
		collectAffectedHandAllocationSeats(observedSeatIDs, touchedSeats) {
			if (touchedSeats === null) return observedSeatIDs;
			const affectedSeats = new Set(touchedSeats);
			if (affectedSeats.size === 0) return [];
			const pendingGroups = new Set(Array.from(this.room.constraintGroups.values(), (group) => {
				const seats = new Set(Array.from(group.cards).flatMap((card) => Array.from(card.seats)));
				group.expectedSlotsByLocation.forEach((_, key) => {
					const location = group.getExpectedLocation(key);
					if (location?.type === "player" && location.subZone === "hand") seats.add(location.seatID);
				});
				return seats;
			}));
			let expanded = true;
			while (expanded) {
				expanded = false;
				for (const seats of pendingGroups) {
					if (!Array.from(seats).some((seatID) => affectedSeats.has(seatID))) continue;
					pendingGroups.delete(seats);
					seats.forEach((seatID) => affectedSeats.add(seatID));
					expanded = true;
				}
			}
			return observedSeatIDs.filter((seatID) => affectedSeats.has(seatID));
		}
		reconcileAnonymousHandCards(allocations) {
			const room = this.room;
			const created = [];
			const released = [];
			room.players.forEach((player, seatID) => {
				if (!player.hasObservedHandCount) return;
				const allocation = allocations.get(seatID);
				if (!allocation?.canReconcileAnonymous) return;
				const materializationTargets = allocation.exactHiddenCards.filter((card) => card.isAnonymous);
				let materialized = false;
				for (const identity of allocation.detachedKnownCards) {
					const target = materializationTargets.shift();
					if (!target) break;
					room.materialize(identity.id, target);
					room.applyPileIdentityReveal([identity.id]);
					created.push(target);
					materialized = true;
				}
				if (materialized) return;
				const missingCount = allocation.anonymousMissingCount;
				if (missingCount > 0) {
					const placeholders = room.createExternalCards([], missingCount);
					placeholders.forEach((card) => {
						card.bindCandidates([seatID], "hand", null, { known: false });
					});
					created.push(...placeholders);
				}
				let excessCount = allocation.anonymousExcessCount;
				for (const card of allocation.exactHiddenCards) {
					if (excessCount <= 0) break;
					if (card.hasRealIdentity) continue;
					room.removeCardsFromConstraintGroups([card]);
					card.moveToPublicZone("outside");
					released.push(card);
					excessCount -= 1;
				}
			});
			if (created.length > 0 || released.length > 0) {}
			return {
				created,
				released
			};
		}
		getResolvedExpectedLocationCandidate(card) {
			const possibleLocations = card.getPossibleLocations();
			if (possibleLocations.length === 1 && possibleLocations[0].type === "popup") return possibleLocations[0];
			if (card.hasLocationCandidates()) {
				const locationCandidates = card.locationCandidates;
				return locationCandidates.length === 1 ? locationCandidates[0] : null;
			}
			if (card.location !== "player" || card.owner === null || card.subZone === null) return null;
			return {
				type: "player",
				seatID: card.owner,
				subZone: card.subZone,
				spellID: card.spellID
			};
		}
		replaceCardInConstraintGroups(previousCard, nextCard) {
			if (previousCard === nextCard) return false;
			let changed = false;
			this.room.constraintGroups.forEach((group) => {
				if (!group.cards.has(previousCard)) return;
				group.cards.delete(previousCard);
				group.cards.add(nextCard);
				changed = true;
			});
			if (changed) this.room.markConstraintGroupsDirty("replaceCardInConstraintGroups");
			return changed;
		}
		removeCardsFromConstraintGroups(cards = []) {
			const cardSet = new Set(cards);
			let changed = false;
			let affectsAmbiguousKnownIndex = false;
			for (const [groupID, group] of this.room.constraintGroups.entries()) {
				cardSet.forEach((card) => {
					if (group.cards.has(card)) {
						affectsAmbiguousKnownIndex = affectsAmbiguousKnownIndex || this.affectsAmbiguousKnownIndex(card);
						const locationKey = createLocationCandidateKey(this.getResolvedExpectedLocationCandidate(card));
						const currentExpected = group.expectedSlotsByLocation.get(locationKey);
						if (locationKey && currentExpected) group.expectedSlotsByLocation.set(locationKey, {
							min: Math.max(0, currentExpected.min - 1),
							max: Math.max(0, currentExpected.max - 1)
						});
						group.cards.delete(card);
						changed = true;
					}
				});
				if (group.cards.size === 0) {
					this.room.constraintGroups.delete(groupID);
					changed = true;
				}
			}
			if (changed && affectsAmbiguousKnownIndex) this.room.markConstraintGroupsDirty("removeCardsFromConstraintGroups");
			return changed;
		}
		createConstraintGroup(options = {}) {
			const groupID = options.id ?? `group_${++this.room.constraintGroupSeq}`;
			const targetSeats = options.candidateSeats ?? [];
			const cards = Array.from(new Set(options.cards ?? []));
			let group = this.room.constraintGroups.get(groupID);
			let structureChanged = false;
			let affectsAmbiguousKnownIndex = cards.some((card) => this.affectsAmbiguousKnownIndex(card));
			if (!group) {
				group = new ConstraintGroup({
					...options,
					id: groupID,
					candidateSeats: targetSeats,
					cards
				});
				this.room.constraintGroups.set(groupID, group);
				structureChanged = true;
			} else {
				affectsAmbiguousKnownIndex = affectsAmbiguousKnownIndex || Array.from(group.cards).some((card) => this.affectsAmbiguousKnownIndex(card));
				const previousCardCount = group.cards.size;
				group.addCards(cards);
				if (group.cards.size !== previousCardCount) structureChanged = true;
				if (targetSeats.length > 0) {
					const nextCandidateSeats = this.room.mergeCandidateSeats(group.candidateSeats, targetSeats);
					if (!areNumberSetsEqual(group.candidateSeats, nextCandidateSeats)) {
						group.candidateSeats = nextCandidateSeats;
						structureChanged = true;
					}
				}
				if (options.expectedSlotsByLocation !== void 0) {
					const nextExpectedSlotsByLocation = group.normalizeExpectedLocationSlots(options.expectedSlotsByLocation);
					if (!areSlotMapsEqual(group.expectedSlotsByLocation, nextExpectedSlotsByLocation)) {
						group.expectedSlotsByLocation = nextExpectedSlotsByLocation;
						structureChanged = true;
					}
				}
				const nextKnown = group.known || options.known === true;
				if (nextKnown !== group.known) {
					group.known = nextKnown;
					structureChanged = true;
				}
				if (options.sourceEvent !== null && options.sourceEvent !== void 0) {
					if (!areSourceEventsEqual(options.sourceEvent, group.sourceEvent)) structureChanged = true;
					group.sourceEvent = options.sourceEvent;
				}
			}
			group.apply();
			if (structureChanged && affectsAmbiguousKnownIndex) this.room.markConstraintGroupsDirty("createConstraintGroup");
			return group;
		}
		affectsAmbiguousKnownIndex(card) {
			if (this.room.ambiguousKnownIndex.items.has(card.id)) return true;
			return isAmbiguousKnownCard(card);
		}
	};
	function normalizeIDs(cardIDs) {
		return getPositiveIDs(cardIDs).sort((left, right) => left - right);
	}
	function normalizeCount(count) {
		const normalized = Math.floor(Number(count));
		return Number.isFinite(normalized) ? Math.max(0, normalized) : 0;
	}
	function isInitialPileShuffle(discardCount, deckCardCount) {
		const normalizedDiscardCount = normalizeCount(discardCount);
		const normalizedDeckCardCount = normalizeCount(deckCardCount);
		return normalizedDiscardCount === 0 || normalizedDeckCardCount > 0 && normalizedDiscardCount === normalizedDeckCardCount;
	}
	var HISTORY_DEPENDENT_WARNINGS = new Set([
		"unexplained-pile-consumption",
		"revealed-pile-identity-without-cohort",
		"revealed-pile-identity-from-empty-cohort",
		"outside-reveal-from-all-in-cohort",
		"pile-reveal-from-empty-cohort",
		"anonymous-pile-insertion-capacity-shortage",
		"pile-identity-capacity-shortage"
	]);
	var PileIdentityLedger = class {
		isFullTracking;
		revision = 0;
		generation = 0;
		identityUniverse = new Set();
		locatedIdentityIDs = new Set();
		knownPileIdentityIDs = new Set();
		knownDiscardIdentityIDs = new Set();
		previousDiscardCount = 0;
		cohorts = [];
		constructor(isFullTracking = () => true) {
			this.isFullTracking = isFullTracking;
		}
		reconcilePileCount(pileCountAfter) {
			this.commit("reconcile:pileCount", () => this.reconcilePileCountInternal(pileCountAfter));
		}
		initialize(cardIDs) {
			const identities = normalizeIDs(cardIDs);
			this.revision += 1;
			this.generation = 0;
			this.identityUniverse = new Set(identities);
			this.locatedIdentityIDs.clear();
			this.knownPileIdentityIDs.clear();
			this.knownDiscardIdentityIDs.clear();
			this.previousDiscardCount = 0;
			this.cohorts = identities.length === 0 ? [] : [{
				generation: 0,
				candidateIdentityIDs: new Set(identities),
				remainingPileCount: identities.length
			}];
		}
		registerAmbiguousOutsideGroup(cardIDs) {
			const identities = normalizeIDs(cardIDs);
			if (identities.length === 0) return false;
			return this.commit("register:ambiguousOutsideGroup", () => {
				identities.forEach((cardID) => this.prepareIdentityForPile(cardID));
				this.cohorts.push({
					generation: this.generation,
					candidateIdentityIDs: new Set(identities),
					remainingPileCount: 0
				});
			});
		}
		applyMove(move) {
			let shuffleTransition;
			const committed = this.commit(`move:${move.eventType}`, () => {
				const cardIDs = normalizeIDs(move.cardIDs);
				const knownCount = cardIDs.length;
				const protocolUnknownCount = Math.max(0, normalizeCount(move.cardCount) - knownCount);
				const knownPileIdentityIDsConsumed = move.fromZone === 1 ? normalizeIDs(move.knownPileIdentityIDsConsumed ?? []).filter((id) => !cardIDs.includes(id)) : [];
				const maxAnonymousPileConsumptionCount = Math.max(0, protocolUnknownCount - knownPileIdentityIDsConsumed.length);
				const anonymousPileConsumptionCount = move.fromZone === 1 ? Math.min(maxAnonymousPileConsumptionCount, normalizeCount(move.anonymousPileConsumptionCount ?? maxAnonymousPileConsumptionCount)) : protocolUnknownCount;
				if (move.eventType === "noop") {
					this.confirmVisiblePileIdentitiesInternal(move.visiblePileIdentityIDsAfter);
					this.previousDiscardCount = normalizeCount(move.discardCountAfter);
					return;
				}
				if (move.eventType === "shuffleDiscardIntoPile") {
					shuffleTransition = this.createShuffleTransition(move);
					this.applyShuffleInternal(move.pileCountAfter, shuffleTransition);
					this.confirmVisiblePileIdentitiesInternal(move.visiblePileIdentityIDsAfter);
					this.reconcilePileCountInternal(move.pileCountAfter);
					this.previousDiscardCount = normalizeCount(move.discardCountAfter);
					return;
				}
				if (move.fromZone === 1 && move.toZone === 1) {
					if (move.toPosition === 65282 && (move.eventType === "moveKnown" || move.eventType === "moveUnknown")) {
						this.insertKnownInternal(cardIDs, cardIDs.length, POSITION_RANDOM);
						this.confirmVisiblePileIdentitiesInternal(move.visiblePileIdentityIDsAfter);
						this.reconcilePileCountInternal(move.pileCountAfter);
						this.previousDiscardCount = normalizeCount(move.discardCountAfter);
						return;
					}
					cardIDs.forEach((cardID) => this.revealIdentityInPileInternal(cardID));
					this.confirmVisiblePileIdentitiesInternal(move.visiblePileIdentityIDsAfter);
					this.reconcilePileCountInternal(move.pileCountAfter);
					this.previousDiscardCount = normalizeCount(move.discardCountAfter);
					return;
				}
				if (move.fromZone === 1) {
					cardIDs.forEach((cardID) => this.revealIdentityFromPileInternal(cardID));
					knownPileIdentityIDsConsumed.forEach((cardID) => this.revealIdentityFromPileInternal(cardID));
					if (anonymousPileConsumptionCount > 0) if (move.consumeAnonymousTopRange === true) this.consumeAnonymousTopRangeInternal(anonymousPileConsumptionCount);
					else if (move.moveType === 18) this.consumeAnonymousInternal(anonymousPileConsumptionCount, POSITION_RANDOM);
					else this.consumeAnonymousInternal(anonymousPileConsumptionCount, move.fromPosition);
				} else if (move.toZone === 1) {
					if (cardIDs.length > 0) this.insertKnownInternal(cardIDs, cardIDs.length, move.toPosition);
					if (protocolUnknownCount > 0) this.degradeToSingleCohortInternal(move.pileCountAfter);
				} else cardIDs.forEach((cardID) => this.revealIdentityOutsidePileInternal(cardID));
				if (move.fromZone === 2) cardIDs.forEach((cardID) => this.knownDiscardIdentityIDs.delete(cardID));
				if (move.toZone === 2) cardIDs.forEach((cardID) => this.knownDiscardIdentityIDs.add(cardID));
				this.confirmVisiblePileIdentitiesInternal(move.visiblePileIdentityIDsAfter);
				this.reconcilePileCountInternal(move.pileCountAfter);
				this.previousDiscardCount = normalizeCount(move.discardCountAfter);
			});
			return committed && shuffleTransition ? {
				committed,
				shuffleTransition
			} : { committed };
		}
		applyReveal(reveal) {
			this.commit(`reveal:${reveal.location}`, () => {
				normalizeIDs(reveal.cardIDs).forEach((cardID) => {
					if (reveal.location === "pile") {
						this.revealIdentityInPileInternal(cardID);
						return;
					}
					this.revealIdentityOutsidePileInternal(cardID);
					if (reveal.location === "discard") {
						this.knownDiscardIdentityIDs.add(cardID);
						return;
					}
					this.knownDiscardIdentityIDs.delete(cardID);
				});
				this.reconcilePileCountInternal(reveal.pileCountAfter);
				this.previousDiscardCount = normalizeCount(reveal.discardCountAfter);
			});
		}
		insertKnown(cardIDs, count, position, reason) {
			this.commit(reason, () => this.insertKnownInternal(cardIDs, count, position));
		}
		anonymizeKnownPileIdentities(cardIDs, reason) {
			const identities = normalizeIDs(cardIDs).filter((cardID) => this.knownPileIdentityIDs.has(cardID));
			if (identities.length === 0) return;
			this.commit(reason, () => this.insertKnownInternal(identities, identities.length, POSITION_RANDOM));
		}
		getUnresolvedIdentityIDs() {
			const identityIDs = new Set();
			this.cohorts.forEach((cohort) => {
				cohort.candidateIdentityIDs.forEach((cardID) => identityIDs.add(cardID));
			});
			return normalizeIDs(Array.from(identityIDs));
		}
		createShuffleTransition(move) {
			const discardCountBefore = normalizeCount(move.discardCountBefore ?? this.previousDiscardCount);
			const recycledIdentityIDs = normalizeIDs(move.knownDiscardIdentityIDsBefore ?? [...this.knownDiscardIdentityIDs]);
			const closesGeneration = !isInitialPileShuffle(discardCountBefore, this.identityUniverse.size);
			const ambiguousDiscardRecycleGroups = (move.ambiguousDiscardRecycleGroups ?? []).map((group) => ({
				candidateIdentityIDs: normalizeIDs(group.candidateIdentityIDs),
				recycledCount: Math.min(normalizeCount(group.recycledCount), normalizeIDs(group.candidateIdentityIDs).length)
			})).filter((group) => group.candidateIdentityIDs.length > 0 && group.recycledCount > 0);
			const ambiguousIdentityIDs = new Set(ambiguousDiscardRecycleGroups.flatMap((group) => group.candidateIdentityIDs));
			return {
				closesGeneration,
				discardCountBefore,
				expiringIdentityIDs: closesGeneration && this.isFullTracking() ? this.getUnresolvedIdentityIDs().filter((cardID) => !ambiguousIdentityIDs.has(cardID)) : [],
				recycledIdentityIDs,
				ambiguousDiscardRecycleGroups
			};
		}
		applyShuffleInternal(pileCountAfter, transition) {
			const discardCountBefore = transition.discardCountBefore;
			const recycledIdentityIDs = transition.recycledIdentityIDs;
			const ambiguousDiscardRecycleGroups = transition.ambiguousDiscardRecycleGroups;
			if (!this.isFullTracking()) {
				if (transition.closesGeneration) this.generation += 1;
				recycledIdentityIDs.forEach((cardID) => this.prepareIdentityForPile(cardID));
				ambiguousDiscardRecycleGroups.forEach((group) => {
					group.candidateIdentityIDs.forEach((cardID) => this.prepareIdentityForPile(cardID));
				});
				this.knownDiscardIdentityIDs.clear();
				this.degradeToSingleCohortInternal(pileCountAfter);
				return;
			}
			const ambiguousRecycledCount = ambiguousDiscardRecycleGroups.reduce((total, group) => total + normalizeCount(group.recycledCount), 0);
			const anonymousDiscardCount = Math.max(0, discardCountBefore - recycledIdentityIDs.length - ambiguousRecycledCount);
			if (!transition.closesGeneration) {
				if (discardCountBefore > 0 || recycledIdentityIDs.length > 0 || ambiguousRecycledCount > 0) {
					recycledIdentityIDs.forEach((cardID) => this.prepareIdentityForPile(cardID));
					if (recycledIdentityIDs.length > 0) this.cohorts.push({
						generation: this.generation,
						candidateIdentityIDs: new Set(recycledIdentityIDs),
						remainingPileCount: Math.min(discardCountBefore, recycledIdentityIDs.length)
					});
					ambiguousDiscardRecycleGroups.forEach((group) => {
						const identities = normalizeIDs(group.candidateIdentityIDs);
						identities.forEach((cardID) => this.prepareIdentityForPile(cardID));
						if (identities.length === 0) return;
						this.cohorts.push({
							generation: this.generation,
							candidateIdentityIDs: new Set(identities),
							remainingPileCount: Math.min(normalizeCount(group.recycledCount), identities.length)
						});
					});
					this.knownDiscardIdentityIDs.clear();
				}
				this.reconcilePileCountInternal(pileCountAfter);
				return;
			}
			this.rotateFromDiscardInternal(recycledIdentityIDs);
			let recycledCohort = this.cohorts[0]?.generation === this.generation ? this.cohorts[0] : void 0;
			ambiguousDiscardRecycleGroups.forEach((group) => {
				const identities = normalizeIDs(group.candidateIdentityIDs);
				identities.forEach((cardID) => this.prepareIdentityForPile(cardID));
				if (identities.length === 0) return;
				const recycledCount = Math.min(normalizeCount(group.recycledCount), identities.length);
				if (!recycledCohort) {
					recycledCohort = {
						generation: this.generation,
						candidateIdentityIDs: new Set(identities),
						remainingPileCount: recycledCount
					};
					this.cohorts.unshift(recycledCohort);
					return;
				}
				const targetCohort = recycledCohort;
				identities.forEach((cardID) => targetCohort.candidateIdentityIDs.add(cardID));
				const mergedRemainingPileCount = targetCohort.remainingPileCount + recycledCount;
				targetCohort.remainingPileCount = Math.min(mergedRemainingPileCount, targetCohort.candidateIdentityIDs.size);
			});
			this.knownDiscardIdentityIDs.clear();
			if (anonymousDiscardCount > 0) {
				this.degradeToSingleCohortInternal(pileCountAfter);
				return;
			}
			this.reconcilePileCountInternal(pileCountAfter);
		}
		consumeAnonymousInternal(count, position) {
			const normalizedCount = normalizeCount(count);
			if (normalizedCount === 0) return;
			if (position === 65282) {
				this.degradeToSingleCohortInternal(Math.max(0, this.getAccountedPileCount() - normalizedCount));
				return;
			}
			let remaining = normalizedCount;
			const indexes = position === 0 ? Array.from({ length: this.cohorts.length }, (_, index) => index) : Array.from({ length: this.cohorts.length }, (_, index) => this.cohorts.length - 1 - index);
			for (const index of indexes) {
				if (remaining === 0) break;
				const cohort = this.cohorts[index];
				const consumed = Math.min(cohort.remainingPileCount, remaining);
				cohort.remainingPileCount -= consumed;
				remaining -= consumed;
			}
			if (remaining > 0) {
				this.degradeToSingleCohortInternal(Math.max(0, this.getAccountedPileCount() - remaining));
				this.warn("unexplained-pile-consumption", {
					requestedCount: normalizedCount,
					unaccountedCount: remaining
				});
			}
		}
		consumeAnonymousTopRangeInternal(count) {
			if (this.cohorts.filter((cohort) => cohort.remainingPileCount > 0).length > 1) this.degradeToSingleCohortInternal(this.getAccountedPileCount());
			this.consumeAnonymousInternal(count, POSITION_TOP);
		}
		revealIdentityFromPileInternal(cardID) {
			if (!(cardID > 0)) return;
			this.identityUniverse.add(cardID);
			this.locatedIdentityIDs.add(cardID);
			if (this.knownPileIdentityIDs.delete(cardID)) return;
			const cohort = this.findIdentityCohort(cardID);
			if (!cohort) {
				this.warn("revealed-pile-identity-without-cohort", { cardID });
				return;
			}
			if (cohort.remainingPileCount <= 0) this.warn("revealed-pile-identity-from-empty-cohort", { cardID });
			else cohort.remainingPileCount -= 1;
			cohort.candidateIdentityIDs.delete(cardID);
			this.removeEmptyCohorts();
		}
		revealIdentityOutsidePileInternal(cardID) {
			if (!(cardID > 0)) return;
			this.identityUniverse.add(cardID);
			this.locatedIdentityIDs.add(cardID);
			if (this.knownPileIdentityIDs.delete(cardID)) return;
			const cohort = this.findIdentityCohort(cardID);
			if (!cohort) return;
			if (this.isFullTracking() && cohort.candidateIdentityIDs.size <= cohort.remainingPileCount) {
				cohort.remainingPileCount = Math.max(0, cohort.remainingPileCount - 1);
				this.warn("outside-reveal-from-all-in-cohort", { cardID });
			}
			cohort.candidateIdentityIDs.delete(cardID);
			this.removeEmptyCohorts();
		}
		revealIdentityInPileInternal(cardID) {
			if (!(cardID > 0) || this.knownPileIdentityIDs.has(cardID)) return;
			this.identityUniverse.add(cardID);
			this.locatedIdentityIDs.add(cardID);
			const cohort = this.findIdentityCohort(cardID);
			if (cohort) {
				if (cohort.remainingPileCount > 0) cohort.remainingPileCount -= 1;
				else this.warn("pile-reveal-from-empty-cohort", { cardID });
				cohort.candidateIdentityIDs.delete(cardID);
				this.removeEmptyCohorts();
			}
			this.knownPileIdentityIDs.add(cardID);
		}
		confirmVisiblePileIdentitiesInternal(cardIDs) {
			normalizeIDs(cardIDs ?? []).forEach((cardID) => this.revealIdentityInPileInternal(cardID));
		}
		insertKnownInternal(cardIDs, count, position) {
			const identities = normalizeIDs(cardIDs);
			if (identities.length === 0) {
				this.insertAnonymousInternal(count, position);
				return;
			}
			if (position === 65282) {
				identities.forEach((cardID) => this.prepareIdentityForPile(cardID));
				const merged = this.mergeAllCohortsInternal();
				identities.forEach((cardID) => merged.candidateIdentityIDs.add(cardID));
				merged.remainingPileCount += identities.length;
			} else {
				identities.forEach((cardID) => this.prepareIdentityForPile(cardID));
				identities.forEach((cardID) => this.revealIdentityInPileInternal(cardID));
			}
			const anonymousCount = Math.max(0, normalizeCount(count) - identities.length);
			if (anonymousCount > 0) this.insertAnonymousInternal(anonymousCount, position);
		}
		insertAnonymousInternal(count, _position) {
			const normalizedCount = normalizeCount(count);
			if (normalizedCount === 0) return;
			const merged = this.mergeAllCohortsInternal();
			this.addUnresolvedUniverseToCohort(merged);
			const targetCount = merged.remainingPileCount + normalizedCount;
			merged.remainingPileCount = this.isFullTracking() ? Math.min(targetCount, merged.candidateIdentityIDs.size) : targetCount;
			if (this.isFullTracking() && targetCount > merged.candidateIdentityIDs.size) this.warn("anonymous-pile-insertion-capacity-shortage", {
				targetCount,
				candidateCount: merged.candidateIdentityIDs.size
			});
		}
		prepareIdentityForPile(cardID) {
			this.identityUniverse.add(cardID);
			this.locatedIdentityIDs.delete(cardID);
			this.knownDiscardIdentityIDs.delete(cardID);
			this.knownPileIdentityIDs.delete(cardID);
			this.removeIdentityFromCohorts(cardID, false);
		}
		rotateFromDiscardInternal(cardIDs) {
			const identities = normalizeIDs(cardIDs);
			identities.forEach((cardID) => this.prepareIdentityForPile(cardID));
			this.generation += 1;
			if (identities.length > 0) this.cohorts.unshift({
				generation: this.generation,
				candidateIdentityIDs: new Set(identities),
				remainingPileCount: identities.length
			});
		}
		reconcilePileCountInternal(pileCountAfter) {
			if (!this.isFullTracking()) {
				this.degradeToSingleCohortInternal(pileCountAfter);
				return;
			}
			const targetPileCount = normalizeCount(pileCountAfter);
			if (Math.max(0, targetPileCount - this.knownPileIdentityIDs.size) === this.getHiddenPileSlotCount()) return;
			this.degradeToSingleCohortInternal(targetPileCount);
		}
		degradeToSingleCohortInternal(pileCountAfter) {
			const merged = this.mergeAllCohortsInternal();
			this.addUnresolvedUniverseToCohort(merged);
			const targetHiddenCount = Math.max(0, normalizeCount(pileCountAfter) - this.knownPileIdentityIDs.size);
			merged.remainingPileCount = this.isFullTracking() ? Math.min(targetHiddenCount, merged.candidateIdentityIDs.size) : targetHiddenCount;
			if (this.isFullTracking() && targetHiddenCount > merged.candidateIdentityIDs.size) this.warn("pile-identity-capacity-shortage", {
				targetHiddenCount,
				candidateCount: merged.candidateIdentityIDs.size
			});
		}
		addUnresolvedUniverseToCohort(cohort) {
			this.identityUniverse.forEach((cardID) => {
				if (this.locatedIdentityIDs.has(cardID) || this.knownPileIdentityIDs.has(cardID)) return;
				cohort.candidateIdentityIDs.add(cardID);
			});
		}
		mergeAllCohortsInternal() {
			const merged = {
				generation: this.generation,
				candidateIdentityIDs: new Set(),
				remainingPileCount: 0
			};
			this.cohorts.forEach((cohort) => {
				cohort.candidateIdentityIDs.forEach((cardID) => merged.candidateIdentityIDs.add(cardID));
				merged.remainingPileCount += cohort.remainingPileCount;
			});
			this.cohorts = [merged];
			return merged;
		}
		removeIdentityFromCohorts(cardID, wasInPile) {
			const cohort = this.findIdentityCohort(cardID);
			if (!cohort) return;
			if (wasInPile && cohort.remainingPileCount > 0) cohort.remainingPileCount -= 1;
			if (this.isFullTracking() && !wasInPile && cohort.candidateIdentityIDs.size <= cohort.remainingPileCount) cohort.remainingPileCount = Math.max(0, cohort.remainingPileCount - 1);
			cohort.candidateIdentityIDs.delete(cardID);
			this.removeEmptyCohorts();
		}
		findIdentityCohort(cardID) {
			return this.cohorts.find((cohort) => cohort.candidateIdentityIDs.has(cardID));
		}
		removeEmptyCohorts() {
			this.cohorts = this.cohorts.filter((cohort) => cohort.candidateIdentityIDs.size > 0 || !this.isFullTracking() && cohort.remainingPileCount > 0);
		}
		getHiddenPileSlotCount() {
			return this.cohorts.reduce((sum, cohort) => sum + cohort.remainingPileCount, 0);
		}
		getAccountedPileCount() {
			return this.knownPileIdentityIDs.size + this.getHiddenPileSlotCount();
		}
		commit(reason, update) {
			const previous = captureState(this);
			try {
				update();
				this.revision += 1;
				return true;
			} catch (error) {
				Object.assign(this, previous);
				this.warn("transaction-rollback", {
					reason,
					error
				});
				return false;
			}
		}
		warn(reason, detail) {
			if (HISTORY_DEPENDENT_WARNINGS.has(reason) && !this.isFullTracking()) return;
			if (trackerLogger.enabled !== false) trackerLogger.warn("牌堆身份账本异常", {
				reason,
				...detail
			});
		}
	};
	function captureState(ledger) {
		return {
			revision: ledger.revision,
			generation: ledger.generation,
			identityUniverse: new Set(ledger.identityUniverse),
			locatedIdentityIDs: new Set(ledger.locatedIdentityIDs),
			knownPileIdentityIDs: new Set(ledger.knownPileIdentityIDs),
			knownDiscardIdentityIDs: new Set(ledger.knownDiscardIdentityIDs),
			previousDiscardCount: ledger.previousDiscardCount,
			cohorts: ledger.cohorts.map((cohort) => ({
				generation: cohort.generation,
				candidateIdentityIDs: new Set(cohort.candidateIdentityIDs),
				remainingPileCount: cohort.remainingPileCount
			}))
		};
	}
	var MAX_TRACKED_CANDIDATE_SEATS = 4;
	var RoomIdentity = class {
		room;
		constructor(room) {
			this.room = room;
		}
		ledger = new PileIdentityLedger(() => this.room.trackingMode === "full");
		_cardIndex = new Map();
		_unlocatedIdentities = new Set();
		_deckIdentities = new Set();
		_suspendedKnownCards = new Set();
		_detachedKnownCards = new Set();
		get cardIndex() {
			return this._cardIndex;
		}
		get unlocatedIdentities() {
			return this._unlocatedIdentities;
		}
		get deckIdentities() {
			return this._deckIdentities;
		}
		get suspendedKnownCards() {
			return this._suspendedKnownCards;
		}
		get detachedKnownCards() {
			return this._detachedKnownCards;
		}
		detachedIdentitySeq = 0;
		cardOrder = new WeakMap();
		trackedCardsCache = null;
		get ledgerView() {
			return this.ledger;
		}
		get trackedCards() {
			if (this._detachedKnownCards.size === 0) return this.room.cards;
			return this.trackedCardsCache ??= [...this.room.cards, ...this._detachedKnownCards];
		}
		reset() {
			this._cardIndex.clear();
			this._unlocatedIdentities.clear();
			this._deckIdentities.clear();
			this._suspendedKnownCards.clear();
			this._detachedKnownCards.clear();
			this.detachedIdentitySeq = 0;
			this.cardOrder = new WeakMap();
			this.trackedCardsCache = null;
			this.ledger = new PileIdentityLedger(() => this.room.trackingMode === "full");
		}
		unbindIdentity(card) {
			this._cardIndex.delete(card.id);
			this._unlocatedIdentities.add(card.id);
			this._deckIdentities.add(card.id);
			this._suspendedKnownCards.delete(card);
		}
		bindIdentity(card) {
			this._deckIdentities.add(card.id);
			this._cardIndex.set(card.id, card);
			this._unlocatedIdentities.delete(card.id);
		}
		discoverIdentity(cardID) {
			this._deckIdentities.add(cardID);
			if (!this._cardIndex.has(cardID)) this._unlocatedIdentities.add(cardID);
		}
		initialize(cardIDs) {
			cardIDs.filter((id) => id > 0).forEach((id) => this.discoverIdentity(id));
			this.ledger.initialize(cardIDs);
		}
		commitMove(move) {
			return this.ledger.applyMove(move);
		}
		commitReveal(reveal) {
			return this.ledger.applyReveal(reveal);
		}
		commitShuffle(move) {
			return this.ledger.applyMove(move);
		}
		reconcilePileCount(count) {
			this.ledger.reconcilePileCount(count);
		}
		registerAmbiguousOutsideGroup(cardIDs) {
			return this.ledger.registerAmbiguousOutsideGroup(cardIDs);
		}
		anonymizeKnownPileIdentities(...args) {
			return this.ledger.anonymizeKnownPileIdentities(...args);
		}
		insertKnown(...args) {
			return this.ledger.insertKnown(...args);
		}
		applyPileIdentityMove(move) {
			try {
				const context = `move:${move.eventType}`;
				this.commitMove({
					...move,
					pileCountAfter: this.room.getZone("pile").cards.length,
					discardCountAfter: this.room.getZone("discard").cards.length
				});
				this.anonymizePileCohortIdentityEntities(context);
			} catch (error) {
				if (trackerLogger.enabled !== false) trackerLogger.warn("牌堆身份账本移动更新失败", {
					error,
					move
				});
			}
		}
		applyPileIdentityReveal(cardIDs, location) {
			try {
				const knownCardIDs = getPositiveIDs(cardIDs);
				const revealGroups = [
					["pile", []],
					["discard", []],
					["outside", []]
				];
				const groupByLocation = new Map(revealGroups);
				knownCardIDs.forEach((cardID) => {
					const card = this._cardIndex.get(cardID);
					if (card && this._detachedKnownCards.has(card)) return;
					const actualLocation = card?.location;
					const revealLocation = actualLocation === "pile" ? "pile" : actualLocation === "discard" ? "discard" : actualLocation ? "outside" : location;
					if (!revealLocation) return;
					groupByLocation.get(revealLocation).push(cardID);
				});
				for (const [revealLocation, groupedCardIDs] of revealGroups) {
					if (groupedCardIDs.length === 0) continue;
					this.commitReveal({
						cardIDs: groupedCardIDs,
						location: revealLocation,
						pileCountAfter: this.room.getZone("pile").cards.length,
						discardCountAfter: this.room.getZone("discard").cards.length
					});
				}
				this.room.pileOrder.observePile(groupByLocation.get("pile"));
			} catch (error) {
				if (trackerLogger.enabled !== false) trackerLogger.warn("牌堆身份账本揭示更新失败", {
					error,
					cardIDs,
					location
				});
			}
		}
		registerCardEntity(card) {
			this._detachedKnownCards.delete(card);
			this.cardOrder.set(card, this.room.cards.length);
			this.room.cards.push(card);
			this.trackedCardsCache = null;
		}
		registerDetachedKnownCard(card) {
			this._detachedKnownCards.add(card);
			const order = 2 ** 32 + this.detachedIdentitySeq++;
			this.cardOrder.set(card, order);
			this.trackedCardsCache = null;
		}
		releaseDetachedKnownCard(card) {
			if (!this._detachedKnownCards.delete(card)) return;
			this.trackedCardsCache = null;
			this.cardOrder.delete(card);
			this.room.removeCardsFromConstraintGroups([card]);
			card.isKnown = false;
			card.moveToPublicZone("outside");
			this.room.notifyCardChanged(card, { type: "detached-identity-released" });
			this.unbindIdentity(card);
			this.room.counter?.removeCard(card);
		}
		getCardOrder(card) {
			return this.cardOrder.get(card);
		}
		hasCardEntity(card) {
			return this.cardOrder.has(card);
		}
		revealPublicCandidates(cardIDs, candidate) {
			const cards = cardIDs.map((cardID) => this.ensureDetachedKnownIdentity(cardID)).filter((card) => Boolean(card));
			cards.forEach((card) => card.setLocationCandidates([candidate], "revealPublicCandidate"));
			this.ledger.applyReveal({
				cardIDs: cards.map((card) => card.id),
				location: candidate.zone === "pile" ? "pile" : candidate.zone === "discard" ? "discard" : "outside",
				pileCountAfter: this.room.getZone("pile").cards.length,
				discardCountAfter: this.room.getZone("discard").cards.length
			});
			if (candidate.zone === "pile") {
				const size = this.room.getZone("pile").cards.length;
				const count = Math.min(candidate.count ?? size, size);
				const position = normalizePublicPosition(candidate.position);
				const start = position === "bottom" ? size - count : 0;
				const end = position === "top" ? count : size;
				this.room.pileOrder.observeRange(cardIDs, start, end);
			}
			this.room.resolveConstraints();
			return cards;
		}
		isOverbroadKnownCard(card) {
			return card.isKnown === true && card.suspended !== true && card.location === "player" && card.seats.size >= MAX_TRACKED_CANDIDATE_SEATS;
		}
		suspendOverbroadKnownCards(cards = this.trackedCards) {
			for (const card of cards) if (this.isOverbroadKnownCard(card)) this.suspendKnownCard(card, "candidateSeats>=4");
		}
		suspendKnownCard(card, reason) {
			if (!card || card.suspended) return;
			this.room.removeCardsFromConstraintGroups([card]);
			card.suspend(reason);
			this._suspendedKnownCards.add(card);
		}
		resumeSuspendedKnownCard(card) {
			if (!card || card.suspended !== true && !this._suspendedKnownCards.has(card)) return;
			card.resume();
			if (this._suspendedKnownCards.delete(card)) this.room.markViewDirty("identity-resumed");
		}
		capturePileMoveSnapshot(context) {
			const pileCards = this.room.getZone("pile").cards;
			const pileCountBefore = pileCards.length;
			const cardIDs = context.pileIdentityEvent?.protocol.CardIDs ?? context.knownIDs;
			if (getMoveZone(context.from) !== "pile" || context.unknownCount <= 0 || context.moveType !== MOVE_TYPE.DRAW) return {
				pileCountBefore,
				knownPileDrawCards: []
			};
			const count = Math.min(Math.max(0, context.cardCount), pileCountBefore);
			return {
				pileCountBefore,
				knownPileDrawCards: (count === 0 ? [] : getMovePosition(context.from) === 0 ? pileCards.slice(0, count) : pileCards.slice(-count)).filter((card) => card.id > 0 && card.isKnown && !cardIDs.includes(card.id))
			};
		}
		commitPileIdentityForMove(context, snapshot) {
			const event = context.pileIdentityEvent;
			const pileCountAfter = this.room.getZone("pile").cards.length;
			const cardIDs = (context.pileIdentityCardIDs ?? event?.protocol.CardIDs ?? context.knownIDs).filter((id) => id > 0);
			const knownPileIdentityIDsConsumed = snapshot.knownPileDrawCards.filter((card) => card.location !== "pile" && card.id > 0).map((card) => card.id);
			const fromZone = event?.protocol.FromZone ?? this.getIdentityZone(context.from);
			this.applyPileIdentityMove({
				eventType: event?.type ?? (context.knownIDs.length > 0 ? "moveKnown" : "moveUnknown"),
				fromZone,
				toZone: event?.protocol.ToZone ?? this.getIdentityZone(context.to),
				cardIDs,
				cardCount: event?.cardCount ?? context.cardCount,
				pileCountBefore: snapshot.pileCountBefore,
				anonymousPileConsumptionCount: fromZone === 1 ? Math.max(0, snapshot.pileCountBefore - pileCountAfter - cardIDs.length - knownPileIdentityIDsConsumed.length) : void 0,
				knownPileIdentityIDsConsumed,
				visiblePileIdentityIDsAfter: this.collectVisiblePileTopIdentityIDs(),
				fromPosition: getMovePosition(context.from),
				toPosition: getMovePosition(context.to),
				moveType: context.moveType,
				consumeAnonymousTopRange: context.consumeAnonymousTopRange,
				spellID: event?.protocol.SpellID ?? context.triggerSpellID
			});
		}
		getIdentityZone(endpoint) {
			if (endpoint.type !== "public") return null;
			if (endpoint.zone === "pile") return 1;
			if (endpoint.zone === "discard") return 2;
			return null;
		}
		collectVisiblePileTopIdentityIDs() {
			const pileCards = this.room.getZone("pile").cards;
			const cardIDs = [];
			for (let index = pileCards.length - 1; index >= 0; index -= 1) {
				const card = pileCards[index];
				if (!card.isKnown || card.id <= 0) break;
				cardIDs.push(card.id);
			}
			return cardIDs;
		}
		anonymizeMoveSourceCards(cards, requireSuccess) {
			if (requireSuccess) {
				const invalidCards = cards.filter((card) => card.isAnonymous || this._cardIndex.get(card.id) !== card);
				if (invalidCards.length > 0) {
					invalidCards.forEach((card) => {
						if (trackerLogger.enabled !== false) trackerLogger.warn("模糊来源实体匿名化失败，身份仍被视为已定位", {
							reason: "moveCards:ambiguousSource:preflight",
							cardID: card.id,
							entityID: card.entityID,
							location: card.location,
							isKnown: card.isKnown
						});
					});
					return {
						success: false,
						pileIdentityIDs: []
					};
				}
			}
			const pileIdentityIDs = [];
			for (const card of cards) {
				const releasedIdentityID = this.anonymizeLocatedIdentity(card, "moveCards:ambiguousSource", { preservePlacement: true });
				if (releasedIdentityID !== null) {
					if (card.location === "pile") pileIdentityIDs.push(releasedIdentityID);
					continue;
				}
				if (trackerLogger.enabled !== false) trackerLogger.warn("模糊来源实体匿名化失败，身份仍被视为已定位", {
					reason: "moveCards:ambiguousSource",
					cardID: card.id,
					entityID: card.entityID,
					location: card.location,
					isKnown: card.isKnown
				});
				if (requireSuccess) return {
					success: false,
					pileIdentityIDs: []
				};
			}
			return {
				success: true,
				pileIdentityIDs
			};
		}
		anonymizeRandomPileReturn(context) {
			if (getMoveZone(context.to) !== "pile" || getMovePosition(context.to) !== 65282 && getMovePosition(context.to) !== "random") return [];
			const inferredIdentityIDs = [];
			context.publicMovedCards.forEach((card) => {
				if (card.id <= 0) return;
				const previousCardID = this.anonymizeLocatedIdentity(card, "moveCards:randomPileReturn");
				if (previousCardID === null) {
					if (trackerLogger.enabled !== false) trackerLogger.warn("随机入堆匿名化失败：card/index 不一致", {
						cardID: card.id,
						entityID: card.entityID,
						sourceEvent: context.sourceEvent
					});
					return;
				}
				card.reset();
				if (!context.knownIDs.includes(previousCardID)) inferredIdentityIDs.push(previousCardID);
			});
			return inferredIdentityIDs;
		}
		anonymizeLocatedIdentity(card, reason = "anonymizeLocatedIdentity", options = {}) {
			const room = this.room;
			if (!card || card.isAnonymous) return null;
			if (this._cardIndex.get(card.id) !== card) return null;
			const { preservePlacement = false } = options;
			const previousCardID = card.id;
			const previousEntityID = card.entityID;
			this.unbindIdentity(card);
			const nextEntityID = room.allocateAnonymousEntityID();
			card.entityID = nextEntityID;
			card.setCardInfo(nextEntityID);
			card.isKnown = false;
			card.suspended = false;
			if (!preservePlacement) {
				card.spellID = null;
				card.setLocationCandidates([], `${reason}:candidates`);
				card.clearSeats(`${reason}:seats`);
				card.subZone = null;
			}
			this._suspendedKnownCards.delete(card);
			room.notifyCardChanged(card, {
				type: "card-identity-anonymized",
				previousCardID,
				previousEntityID,
				entityID: nextEntityID,
				reason,
				preservePlacement
			});
			return previousCardID;
		}
		releaseUnknownPlaceholderToOutside(card, reason) {
			const previousCardID = card.id;
			if (previousCardID > 0 && card.isKnown === true) {
				if (trackerLogger.enabled !== false) trackerLogger.warn("拒绝将已知正 ID 卡牌按暗占位移出追踪区", {
					reason,
					cardID: previousCardID,
					entityID: card.entityID,
					location: card.location
				});
				return null;
			}
			const shouldReleaseIdentity = previousCardID > 0 && card.isKnown !== true;
			const releasedIdentityID = shouldReleaseIdentity ? this.anonymizeLocatedIdentity(card, `${reason}:releaseIdentity`) : null;
			if (shouldReleaseIdentity && releasedIdentityID === null) {
				if (trackerLogger.enabled !== false) trackerLogger.warn("正 ID 暗占位移出追踪区前释放身份失败，改为暂停身份", {
					reason,
					cardID: previousCardID,
					entityID: card.entityID,
					indexedCardID: this._cardIndex.get(previousCardID)?.id ?? null
				});
				card.confirmKnown();
				this.suspendKnownCard(card, `${reason}:releaseIdentityFailed`);
				return null;
			}
			card.moveToPublicZone("outside");
			if (releasedIdentityID !== null) {}
			return releasedIdentityID;
		}
		findPublicZoneEntry(card) {
			const room = this.room;
			const zoneID = card.location;
			if (!isPublicZoneName(zoneID)) return null;
			const zone = room.zones.get(zoneID);
			if (!zone || !zone.cards.includes(card)) return null;
			return [zoneID, zone];
		}
		probeMaterialize(cardID, target = null) {
			const normalizedCardID = Number(cardID);
			if (!(normalizedCardID > 0)) return null;
			const existing = this._cardIndex.get(normalizedCardID);
			if (existing) {
				if (this._detachedKnownCards.has(existing)) return target?.isAnonymous ? target : null;
				return existing;
			}
			if (!target || target.hasRealIdentity) return null;
			if (this._deckIdentities.has(normalizedCardID) && !this._unlocatedIdentities.has(normalizedCardID)) return null;
			return target;
		}
		materialize(cardID, target = null) {
			const room = this.room;
			const probedCard = this.probeMaterialize(cardID, target);
			if (!probedCard) return null;
			const existing = this._cardIndex.get(cardID);
			if (existing) {
				if (this._detachedKnownCards.has(existing) && target?.isAnonymous) {
					room.constraints.replaceCardInConstraintGroups(existing, target);
					this.releaseDetachedKnownCard(existing);
					return this.materialize(cardID, target);
				}
				if (target && target !== existing && target.isAnonymous) this.materializeExistingIdentityAtTarget(existing, target);
				existing.confirmKnown();
				this.resumeSuspendedKnownCard(existing);
				return existing;
			}
			if (!this._deckIdentities.has(cardID)) {
				this._deckIdentities.add(cardID);
				this._unlocatedIdentities.add(cardID);
			}
			probedCard.materializeIdentity(cardID);
			probedCard.confirmKnown();
			this._cardIndex.set(cardID, probedCard);
			this._unlocatedIdentities.delete(cardID);
			room.counter?.addCard(probedCard);
			room.notifyCardChanged(probedCard, {
				type: "card-identity-materialized",
				cardID
			});
			return probedCard;
		}
		materializeAtPublicEndpoint(cardIDs, zoneID, position) {
			const targets = this.room.getPublicEndpointCards(zoneID, cardIDs.length, position);
			const availableTargets = targets.filter((card) => card.isAnonymous);
			return cardIDs.map((cardID) => {
				const existing = this._cardIndex.get(cardID);
				const target = existing && targets.includes(existing) ? existing : availableTargets.shift();
				return this.materialize(cardID, target ?? null);
			}).filter((card) => Boolean(card));
		}
		resolvePublicKnownCards(ids, target = null, logger = trackerLogger) {
			const room = this.room;
			if (target) this.materializeAtPublicEndpoint(ids, target.zoneName, target.position);
			const existingCards = room.findCardsByIDs(ids).filter((card) => !this._detachedKnownCards.has(card));
			const existingIDs = new Set(existingCards.map((card) => card.id));
			const missingIDs = ids.filter((id) => !existingIDs.has(id) && !this._unlocatedIdentities.has(id) && !this._cardIndex.has(id));
			const createdCards = missingIDs.length > 0 ? this.createExternalCards(missingIDs, missingIDs.length) : [];
			const cardMap = new Map();
			existingCards.forEach((card) => cardMap.set(card.id, card));
			createdCards.forEach((card) => cardMap.set(card.id, card));
			const unresolvedIdentityIDs = ids.filter((id) => !cardMap.has(id) && this._unlocatedIdentities.has(id));
			if (unresolvedIdentityIDs.length > 0) {
				if (logger.enabled !== false) logger.warn("揭示身份未能物化到匿名槽，已从已知牌集合中略过", {
					reason: "resolveKnownCards:unresolvedUnlocatedIdentity",
					unresolvedIdentityIDs,
					target
				});
			}
			return ids.map((id) => cardMap.get(id)).filter((card) => Boolean(card));
		}
		materializeExistingIdentityAtTarget(existing, target) {
			const room = this.room;
			if (target.hasRealIdentity) return;
			if ((existing.location === "player" || existing.location === "popup") && existing.isKnown !== true) {
				const oldSubZone = existing.subZone ?? "hand";
				const oldSeats = Array.from(existing.seats, Number);
				const oldSpellID = existing.spellID;
				const oldPopupSpaceID = existing.popupSpaceID;
				const oldLocationCandidates = existing.locationCandidates;
				const targetZoneEntry = this.findPublicZoneEntry(target);
				if (!targetZoneEntry) return;
				const [targetZoneID, targetZone] = targetZoneEntry;
				room.removeCardsFromConstraintGroups([target]);
				room.constraints.replaceCardInConstraintGroups(existing, target);
				existing.moveToPublicZone(targetZoneID);
				targetZone.replaceCard(target, existing);
				target.bindCandidates(oldSeats, oldSubZone, oldSpellID, { known: false });
				if (oldPopupSpaceID !== null) target.resolveLocationCandidate({
					type: "popup",
					spaceID: oldPopupSpaceID
				});
				if (oldLocationCandidates.length > 0) target.setLocationCandidates(oldLocationCandidates, "materialize:interop:placeholder");
				room.movement.hiddenMarks.placeholders.replaceHiddenMarkPlaceholder(existing, target);
				replacePopupSpaceCard(room, existing, target);
				return;
			}
			if (existing.location !== "outside" && existing.location !== "suspended") return;
			const targetZoneEntry = this.findPublicZoneEntry(target);
			if (!targetZoneEntry) return;
			const [targetZoneID, targetZone] = targetZoneEntry;
			existing.moveToPublicZone(targetZoneID);
			targetZone.replaceCard(target, existing);
			target.moveToPublicZone("outside");
		}
		createExternalCards(cardIDs = [], count = cardIDs.length) {
			const room = this.room;
			const ids = cardIDs.filter((id) => id > 0);
			const unknownCount = Math.max(0, Number(count) || 0, cardIDs.length) - ids.length;
			const cards = [...ids.map((id) => {
				const card = new Card(id, room);
				this.registerCardEntity(card);
				this._deckIdentities.add(card.id);
				this._cardIndex.set(card.id, card);
				this._unlocatedIdentities.delete(card.id);
				return card;
			}), ...Array.from({ length: unknownCount }, () => {
				const card = new Card(0, room);
				this.registerCardEntity(card);
				return card;
			})];
			cards.forEach((card) => card.moveToPublicZone("outside"));
			cards.forEach((card) => room.counter?.addCard(card));
			return cards;
		}
		anonymizePileCohortIdentityEntities(context) {
			const room = this.room;
			const pile = room.getZone("pile");
			const cohortIdentityIDs = new Set(room.pileIdentityLedger.getUnresolvedIdentityIDs());
			if (cohortIdentityIDs.size === 0) return [];
			const anonymizedIdentityIDs = [];
			pile.cards.slice().forEach((card) => {
				const cardID = card.id;
				if (!(cardID > 0) || !cohortIdentityIDs.has(cardID)) return;
				const releasedIdentityID = this.anonymizeLocatedIdentity(card, `${context}:cohortPileProjection`);
				if (releasedIdentityID === null) {
					if (trackerLogger.enabled !== false) trackerLogger.warn("牌堆 cohort 身份投影匿名化失败", {
						context,
						cardID,
						entityID: card.entityID,
						location: card.location
					});
					return;
				}
				anonymizedIdentityIDs.push(releasedIdentityID);
			});
			if (anonymizedIdentityIDs.length > 0) {}
			return anonymizedIdentityIDs;
		}
		suspendUnresolvedPileIdentitiesForShuffle(identityIDs, recycledIdentityIDs) {
			const room = this.room;
			const suspendedIdentityIDs = [];
			const anonymizedIdentityIDs = [];
			identityIDs.forEach((cardID) => {
				if (!(cardID > 0) || recycledIdentityIDs.has(cardID)) return;
				const existing = this._cardIndex.get(cardID);
				if (existing && (existing.suspended === true || this._suspendedKnownCards.has(existing))) return;
				if (existing) {
					const releasedIdentityID = this.anonymizeLocatedIdentity(existing, "shufflePile:expiredCohortIdentity", { preservePlacement: true });
					if (releasedIdentityID === null) {
						if (trackerLogger.enabled !== false) trackerLogger.warn("洗牌关闭旧牌堆世代时释放暗实体身份失败", {
							cardID,
							entityID: existing.entityID,
							location: existing.location
						});
						return;
					}
					anonymizedIdentityIDs.push(releasedIdentityID);
				} else if (!this._unlocatedIdentities.has(cardID)) {
					if (trackerLogger.enabled !== false) trackerLogger.warn("洗牌关闭旧牌堆世代时身份不在 Room 分区中", { cardID });
					return;
				}
				if (!this.createDetachedSuspendedIdentity(cardID)) {
					if (trackerLogger.enabled !== false) trackerLogger.warn("洗牌关闭旧牌堆世代时创建 suspended 展示实体失败", { cardID });
					return;
				}
				suspendedIdentityIDs.push(cardID);
			});
			if (suspendedIdentityIDs.length > 0) room.markViewDirty("pile-generation-suspended");
			return {
				suspendedIdentityIDs,
				anonymizedIdentityIDs
			};
		}
		createDetachedSuspendedIdentity(cardID) {
			const room = this.room;
			if (!(cardID > 0) || this._cardIndex.has(cardID)) return null;
			if (!this._unlocatedIdentities.has(cardID)) return null;
			const card = this.createKnownIdentity(cardID, true);
			this.registerCardEntity(card);
			this.bindIdentity(card);
			this._suspendedKnownCards.add(card);
			room.counter?.addCard(card);
			return card;
		}
		ensureDetachedKnownIdentity(cardID) {
			const room = this.room;
			if (!(cardID > 0)) return null;
			const existing = this._cardIndex.get(cardID);
			if (existing) {
				existing.confirmKnown();
				this.resumeSuspendedKnownCard(existing);
				return existing;
			}
			const card = this.createKnownIdentity(cardID, false);
			this.registerDetachedKnownCard(card);
			this.bindIdentity(card);
			room.counter?.addCard(card);
			return card;
		}
		createKnownIdentity(cardID, suspended) {
			const card = new Card(cardID, this.room);
			card.location = suspended ? "suspended" : "outside";
			card.isKnown = true;
			card.suspended = suspended;
			card.syncTimestamp();
			return card;
		}
	};
	function appendIntents(target, result) {
		if (!result) return;
		if (Array.isArray(result)) {
			target.push(...result);
			return;
		}
		target.push(result);
	}
	var RoomMoveEvents = class {
		room;
		plugins = new Map();
		registrationSequence = 0;
		legacySequence = 0;
		constructor(room) {
			this.room = room;
		}
		get moveEventHandlers() {
			const handlers = new Map();
			for (const { plugin } of this.getOrderedEntries(this.plugins.values())) {
				if (!plugin.decorateMove) continue;
				for (const spellID of new Set(plugin.spellIDs ?? ["*"])) {
					const registered = handlers.get(spellID);
					if (registered) registered.push(plugin.decorateMove);
					else handlers.set(spellID, [plugin.decorateMove]);
				}
			}
			return handlers;
		}
		registerMoveEventHandler(spellID, handler) {
			this.registerSkillPlugin({
				id: `legacy:${++this.legacySequence}`,
				spellIDs: [spellID],
				decorateMove: handler
			});
		}
		registerSkillPlugin(plugin) {
			if (this.plugins.has(plugin.id)) throw new Error(`技能插件重复注册: ${plugin.id}`);
			const isWildcard = !plugin.spellIDs || plugin.spellIDs.includes("*");
			this.plugins.set(plugin.id, {
				plugin,
				order: ++this.registrationSequence,
				isWildcard
			});
		}
		getSkillMoveRules(spellID) {
			const plugins = this.selectPlugins([spellID]);
			return {
				positionRule: (event) => plugins.reduce((positions, plugin) => ({
					...positions,
					...plugin.positionRule?.(event)
				}), {}),
				sameZoneShowMode: (event) => {
					for (const plugin of plugins) {
						const mode = plugin.sameZoneShowMode?.(event);
						if (mode !== void 0) return mode;
					}
				}
			};
		}
		getPileGainSelection(spellID, seatID) {
			for (const plugin of this.selectPlugins([spellID])) {
				const selection = plugin.pileSelectionRule?.(this.room, seatID, spellID);
				if (selection !== void 0) return selection;
			}
		}
		getOrderedEntries(entries) {
			return [...entries].sort((left, right) => {
				const priorityDiff = (left.plugin.priority ?? 0) - (right.plugin.priority ?? 0);
				if (priorityDiff !== 0) return priorityDiff;
				if (left.isWildcard !== right.isWildcard) return left.isWildcard ? -1 : 1;
				return left.order - right.order;
			});
		}
		selectPlugins(spellIDs) {
			const selected = new Set();
			for (const entry of this.plugins.values()) if (entry.isWildcard) selected.add(entry);
			for (const spellID of spellIDs) for (const entry of this.plugins.values()) if (entry.plugin.spellIDs?.includes(spellID)) selected.add(entry);
			return this.getOrderedEntries(selected).map((entry) => entry.plugin);
		}
		beforeNormalizeMove(patched, raw) {
			for (const plugin of this.selectPlugins([patched.SpellID])) if (plugin.beforeNormalizeMove?.(patched, raw, this.room) === "defer") return "defer";
		}
		decorateMoveEvent(event) {
			const spellIDs = Array.from(new Set([event.protocol.SpellID, getMoveCallbackSpellID(event, event.protocol.SpellID)])).filter((spellID) => spellID != null);
			return this.selectPlugins(spellIDs).reduce((nextEvent, plugin) => {
				try {
					const decorated = plugin.decorateMove?.(nextEvent, this.room);
					return decorated ? decorated : nextEvent;
				} catch (error) {
					if (trackerLogger.enabled !== false) {
						trackerLogger.warn("移动事件装饰失败", {
							pluginID: plugin.id,
							spellIDs,
							event: nextEvent.protocol
						});
						console.error("[Refactor] 移动事件装饰失败:", error);
					}
					return nextEvent;
				}
			}, event);
		}
		afterMoveCommitted(event) {
			const intents = [];
			this.notifyPlugins(this.selectPlugins([event.protocol.SpellID, getMoveCallbackSpellID(event, event.protocol.SpellID)].filter((id) => id != null)), "afterMoveCommitted", (plugin) => appendIntents(intents, plugin.afterMoveCommitted?.(event, this.room)));
			return intents;
		}
		notifyCardsRevealed(cardIDs) {
			const ids = Object.freeze([...new Set(cardIDs.filter((id) => id > 0))]);
			if (ids.length === 0) return;
			this.notifyPlugins(this.getOrderedEntries(this.plugins.values()).map((entry) => entry.plugin), "onCardsRevealed", (plugin) => plugin.onCardsRevealed?.(ids, this.room));
		}
		dispatchSkillProtocolEvent(event) {
			const intents = [];
			for (const { plugin } of this.getOrderedEntries(this.plugins.values())) appendIntents(intents, plugin.onProtocolEvent?.(event, this.room));
			return intents;
		}
		onDeckInitialized() {
			this.notifyPlugins(this.getOrderedEntries(this.plugins.values()).map((entry) => entry.plugin), "onDeckInitialized", (plugin) => plugin.onDeckInitialized?.(this.room));
		}
		notifyPlugins(plugins, phase, notify) {
			for (const plugin of plugins) try {
				notify(plugin);
			} catch (error) {
				if (trackerLogger.enabled !== false) trackerLogger.warn("技能生命周期通知失败", {
					pluginID: plugin.id,
					phase,
					error
				});
			}
		}
		clear() {
			this.plugins.clear();
			this.registrationSequence = 0;
			this.legacySequence = 0;
		}
	};
	var RoomReconnect = class {
		room;
		pendingSnapshot = null;
		pendingHandSnapshots = new Map();
		constructor(room) {
			this.room = room;
		}
		restore(snapshot) {
			if (!this.room.isDeckReady) {
				this.pendingSnapshot = snapshot;
				return;
			}
			const revealedIDs = [];
			for (const info of snapshot.SeatInfos ?? []) {
				const player = this.room.getPlayer(info.SeatID);
				if (!player) continue;
				this.retireStalePlayerCards(info);
				revealedIDs.push(...this.restorePlayerZone(info, "equip"));
				revealedIDs.push(...this.restorePlayerZone(info, "judge"));
				this.room.syncObservedPlayerHandCount(info.SeatID, info.HandCardCount, { resolve: false });
				if (info.CharacterID !== void 0) this.room.game.setGeneral(info.SeatID, info.CharacterID);
				if (info.Figure !== void 0) player.figure = info.Figure;
			}
			this.room.applyPileIdentityReveal(revealedIDs);
			if (snapshot.CardPileCount !== void 0) this.room.restorePileCount(snapshot.CardPileCount);
			this.room.resolveConstraints();
			this.room.notifyCardsRevealed(revealedIDs);
			this.room.markViewDirty("reconnect:snapshot");
		}
		restoreHand(snapshot) {
			if (!this.room.isDeckReady) {
				this.pendingHandSnapshots.set(snapshot.SeatIndex, snapshot);
				return;
			}
			if (!this.room.getPlayer(snapshot.SeatIndex)) return;
			const knownIDs = snapshot.CardIDs.filter((cardID) => cardID > 0);
			this.retireStaleHandCards(snapshot.SeatIndex, new Set(knownIDs));
			for (const cardID of knownIDs) {
				const card = this.resolveKnownCard(cardID);
				if (!card) continue;
				this.room.clearCardsFromPublicZones([card]);
				this.room.removeCardsFromConstraintGroups([card]);
				card.bindCandidates([snapshot.SeatIndex], "hand", null, { known: true });
			}
			this.room.syncObservedPlayerHandCount(snapshot.SeatIndex, snapshot.Count, { resolve: false });
			this.room.applyPileIdentityReveal(knownIDs);
			this.room.resolveConstraints();
			this.room.notifyCardsRevealed(knownIDs);
			this.room.markViewDirty("reconnect:hand-snapshot");
		}
		onDeckInitialized() {
			if (this.pendingSnapshot) {
				const snapshot = this.pendingSnapshot;
				this.pendingSnapshot = null;
				this.restore(snapshot);
			}
			for (const snapshot of this.pendingHandSnapshots.values()) this.restoreHand(snapshot);
			this.pendingHandSnapshots.clear();
		}
		clear() {
			this.pendingSnapshot = null;
			this.pendingHandSnapshots.clear();
		}
		retireStaleHandCards(seatID, knownIDs) {
			const knownHandCards = this.room.getPlayer(seatID)?.knownHandCards ?? [];
			for (const card of knownHandCards) {
				if (knownIDs.has(card.id)) continue;
				this.room.identity.suspendKnownCard(card, "reconnect:staleHand");
			}
		}
		retireStalePlayerCards(info) {
			const equipIDs = new Set(info.EquipCards.map((card) => card.CardId));
			const judgeIDs = new Set(info.JudgeCards.map((card) => card.CardId));
			const cards = this.room.trackedCards.filter((card) => card.location === "player" && card.seats.has(info.SeatID));
			for (const card of cards) {
				const staleZone = card.subZone === "equip" && !equipIDs.has(card.id) || card.subZone === "judge" && !judgeIDs.has(card.id);
				const staleHand = card.subZone === "hand" && card.isKnown && card.seats.size === 1 && !card.hasLocationCandidates();
				if (!staleZone && !staleHand) continue;
				if (card.id > 0 && card.isKnown) {
					this.room.identity.suspendKnownCard(card, "reconnect:stalePlayerZone");
					continue;
				}
				this.room.removeCardsFromConstraintGroups([card]);
				const releasedID = this.room.identity.releaseUnknownPlaceholderToOutside(card, "reconnect:stalePlayerZone");
				if (releasedID !== null) this.room.identity.registerAmbiguousOutsideGroup([releasedID]);
			}
		}
		restorePlayerZone(info, subZone) {
			const cards = subZone === "equip" ? info.EquipCards : info.JudgeCards;
			const count = subZone === "equip" ? info.EquipCardCount : info.JudgeCardCount;
			const knownIDs = [];
			for (const data of cards) {
				if (!(data.CardId > 0)) continue;
				const card = this.resolveKnownCard(data.CardId);
				if (!card) continue;
				this.room.clearCardsFromPublicZones([card]);
				this.room.removeCardsFromConstraintGroups([card]);
				card.bindCandidates([info.SeatID], subZone, "SpellId" in data ? data.SpellId : null, { known: true });
				knownIDs.push(data.CardId);
			}
			this.room.createExternalCards([], Math.max(0, count - knownIDs.length)).forEach((card) => {
				card.bindCandidates([info.SeatID], subZone);
			});
			return knownIDs;
		}
		resolveKnownCard(cardID) {
			const existing = this.room.cardIndex.get(cardID);
			const target = !existing || this.room.detachedKnownCards.has(existing) ? this.room.createExternalCards([], 1)[0] : null;
			return this.room.materialize(cardID, target);
		}
	};
	function getCardPlayerLocationCandidates(card) {
		return getPlayerLocationCandidates(card.getPossibleLocations());
	}
	function getUnknownPlayerSourceCards(room, seatID, subZone = "hand", spellID = null, excludedCards = []) {
		const exactCards = [];
		const candidateCards = [];
		const excluded = new Set(excludedCards);
		for (const card of room.refreshPlayerSnapshot()) {
			if (excluded.has(card)) continue;
			if (card.isKnown === true || card.suspended === true) continue;
			if (!getCardPlayerLocationCandidates(card).some((candidate) => candidate.seatID === seatID && candidate.subZone === subZone && (subZone !== "mark" || spellID === null || candidate.spellID === spellID))) continue;
			if (isExactUnknownPlayerSourceCard(card, seatID)) exactCards.push(card);
			else candidateCards.push(card);
		}
		return [...exactCards, ...candidateCards];
	}
	function isExactUnknownPlayerSourceCard(card, seatID) {
		return seatID !== null && card.location === "player" && card.isKnown !== true && card.suspended !== true && card.owner === seatID && !card.hasLocationCandidates();
	}
	function getUnknownStoredSourceCards(room, context, excludedCards = []) {
		if (getMoveZone(context.from) === "popup") {
			const excluded = new Set(excludedCards);
			return getPopupSpaceCards(room, getPopupSpaceID(context.from)).filter((card) => !card.isKnown && !card.hasLocationCandidates() && !excluded.has(card));
		}
		if (context.from.type !== "player") return [];
		return getUnknownPlayerSourceCards(room, context.from.seatID, context.from.subZone, getMoveMarkSpellID(context.from), excludedCards);
	}
	function takeUnknownCardsFromPlayer(room, seatID, count, subZone = "hand", spellID = null) {
		if (!(count > 0)) return [];
		return getUnknownPlayerSourceCards(room, seatID, subZone, spellID).slice(0, count);
	}
	function getPlayerHandCardsBySeat(room, seatID) {
		return room.refreshPlayerSnapshot().filter((card) => card.subZone === "hand" && card.seats.has(seatID));
	}
	function getKnownHandCardsBySeat(room, seatID) {
		return getPlayerHandCardsBySeat(room, seatID).filter((card) => card.isKnown === true);
	}
	var RoomMovementCandidates = class {
		room;
		constructor(room) {
			this.room = room;
		}
		shouldPropagateRandomHandTransferCandidates({ sourceSeat, targetSeat, count, unknownCount, sourceHandTotalObserved = false, sourceHandTotalBefore = 0, sourceHandUnknownCount = 0, sourceEvent }) {
			if (!hasRandomHandTransferRoute(sourceSeat, targetSeat, count)) return false;
			if (sourceEvent?.type === "showCards") return false;
			if (!(unknownCount > 0)) return false;
			if (sourceHandTotalObserved) return sourceHandTotalBefore > sourceHandUnknownCount;
			return true;
		}
		markRandomHandTransferCandidates(options) {
			const source = this.prepareRandomHandTransfer(options);
			if (!source) return [];
			const sourceCandidateCards = this.allocateRandomHandTransferSource(source);
			if (sourceCandidateCards.length === 0) return [];
			this.createRandomHandTransferConstraint(sourceCandidateCards, source);
			return sourceCandidateCards;
		}
		prepareRandomHandTransfer({ fromSeat, targetSeat, count, sourceTotalBefore, sourceHandTotalObserved = false, sourceUnknownCount, sourceEvent, force = false }) {
			if (fromSeat === null || targetSeat === null || !hasRandomHandTransferRoute(fromSeat, targetSeat, count)) return null;
			const sourcePlayer = this.room.getPlayer(fromSeat);
			const observedSourceTotal = sourceTotalBefore ?? (sourcePlayer?.hasObservedHandCount ? sourcePlayer.observedHandCount : void 0);
			const observedUnknownCount = sourceUnknownCount ?? (sourcePlayer?.hasObservedHandCount ? sourcePlayer.unknownCardCount : void 0);
			if (!force && (sourceHandTotalObserved || sourcePlayer?.hasObservedHandCount) && typeof observedSourceTotal === "number" && typeof observedUnknownCount === "number" && observedSourceTotal <= observedUnknownCount) return null;
			const existingSourceCards = getPlayerHandCardsBySeat(this.room, fromSeat);
			if (!force && !(sourceHandTotalObserved || sourcePlayer?.hasObservedHandCount) && !existingSourceCards.some((card) => card.isKnown === true)) return null;
			if (this.room.trackingMode === "degraded" && !(sourceHandTotalObserved || sourcePlayer?.hasObservedHandCount)) {
				const knownCards = existingSourceCards.filter((card) => card.isKnown);
				knownCards.forEach((card) => card.addSeat(targetSeat, "randomHandTransferCandidates"));
				this.invalidateHandTransferConstraintsForCards(knownCards, fromSeat, targetSeat);
				if (knownCards.length > 0) this.room.createConstraintGroup({
					cards: knownCards,
					expectedSlotsByLocation: new Map([[createLocationCandidateKey({
						type: "player",
						seatID: targetSeat,
						subZone: "hand",
						spellID: null
					}), {
						min: 0,
						max: count
					}]]),
					known: false,
					sourceEvent: sourceEvent ?? { type: "randomHandTransferCandidates" }
				});
				return null;
			}
			const exclusiveSourceCards = existingSourceCards.filter((card) => card.seats.size === 1);
			const ambiguousSourceCards = existingSourceCards.filter((card) => card.seats.size > 1);
			const sourceTotal = sourceTotalBefore ?? (sourcePlayer?.hasObservedHandCount ? sourcePlayer.observedHandCount : exclusiveSourceCards.length > 0 ? exclusiveSourceCards.length : existingSourceCards.length);
			if (sourceTotal < count || sourceTotal <= 0) {
				if (trackerLogger.enabled !== false) trackerLogger.warn("随机手牌转移无法建立完整实体候选覆盖", {
					fromSeat,
					targetSeat,
					count,
					sourceTotal,
					existingEntityCount: existingSourceCards.length,
					exclusiveEntityCount: exclusiveSourceCards.length,
					ambiguousEntityCount: ambiguousSourceCards.length,
					reason: "insufficientSource"
				});
				return null;
			}
			if (exclusiveSourceCards.length > sourceTotal) {
				if (trackerLogger.enabled !== false) trackerLogger.warn("随机手牌转移无法建立完整实体候选覆盖", {
					fromSeat,
					targetSeat,
					count,
					sourceTotal,
					existingEntityCount: existingSourceCards.length,
					exclusiveEntityCount: exclusiveSourceCards.length,
					ambiguousEntityCount: ambiguousSourceCards.length,
					reason: "entityOverflow"
				});
				return null;
			}
			return {
				existingSourceCards,
				exclusiveSourceCards,
				sourceTotal,
				fromSeat,
				targetSeat,
				count,
				sourceEvent
			};
		}
		allocateRandomHandTransferSource({ existingSourceCards, exclusiveSourceCards, sourceTotal, fromSeat, targetSeat }) {
			const seedSourceCards = exclusiveSourceCards.length === sourceTotal ? exclusiveSourceCards : existingSourceCards;
			const missingEntityCount = Math.max(0, sourceTotal - seedSourceCards.length);
			const fallbackCards = missingEntityCount > 0 ? this.room.createExternalCards([], missingEntityCount) : [];
			fallbackCards.forEach((card) => {
				card.bindCandidates([fromSeat], "hand", null, { known: false });
			});
			const sourceCandidateCards = seedSourceCards.concat(fallbackCards);
			if (exclusiveSourceCards.length === sourceTotal ? sourceCandidateCards.length !== sourceTotal : sourceCandidateCards.length < sourceTotal) return [];
			sourceCandidateCards.forEach((card) => {
				card.addSeat(targetSeat, "randomHandTransferCandidates");
			});
			this.invalidateHandTransferConstraintsForCards(sourceCandidateCards, fromSeat, targetSeat);
			return sourceCandidateCards;
		}
		createRandomHandTransferConstraint(sourceCandidateCards, { sourceTotal, fromSeat, targetSeat, count, sourceEvent, existingSourceCards, exclusiveSourceCards }) {
			const candidateSeats = Array.from(new Set(sourceCandidateCards.flatMap((card) => Array.from(card.seats)).concat(targetSeat)));
			const createdAnonymousCount = Math.max(0, sourceTotal - (exclusiveSourceCards.length === sourceTotal ? exclusiveSourceCards.length : existingSourceCards.length));
			const fromHandKey = createLocationCandidateKey({
				type: "player",
				seatID: fromSeat,
				subZone: "hand",
				spellID: null
			});
			const targetHandKey = createLocationCandidateKey({
				type: "player",
				seatID: targetSeat,
				subZone: "hand",
				spellID: null
			});
			this.room.createConstraintGroup({
				cards: sourceCandidateCards,
				candidateSeats,
				expectedSlotsByLocation: new Map([[fromHandKey, sourceTotal - count], [targetHandKey, count]]),
				known: false,
				sourceEvent: sourceEvent ?? { type: "randomHandTransferCandidates" }
			});
			if (trackerLogger.enabled !== false) trackerLogger.info("手牌候选传播", {
				fromSeat,
				targetSeat,
				count,
				sourceTotal,
				expectedSourceSlots: sourceTotal - count,
				expectedTargetSlots: count,
				createdAnonymousCount,
				cards: sourceCandidateCards.filter((card) => card.isKnown === true).map((card) => ({
					id: card.id,
					name: card.name,
					seats: Array.from(card.seats)
				})),
				hiddenEntityCount: sourceCandidateCards.filter((card) => card.isKnown !== true).length
			});
		}
		markStoredToHandCandidates({ fromPopupSpaceID, fromSeat, fromSpellID, toSeat, count, sourceEvent }) {
			if (!(count > 0) || toSeat === null) return false;
			const markCandidate = fromPopupSpaceID !== void 0 ? {
				type: "popup",
				spaceID: fromPopupSpaceID
			} : fromSeat !== null && fromSpellID !== null ? {
				type: "player",
				seatID: fromSeat,
				subZone: "mark",
				spellID: fromSpellID
			} : null;
			if (!markCandidate) return false;
			const isPopup = markCandidate.type === "popup";
			const spaceCards = markCandidate.type === "popup" ? getPopupSpaceCards(this.room, markCandidate.spaceID) : [];
			if (isPopup && spaceCards.some((card) => !card.isKnown)) return false;
			const markCards = markCandidate.type === "popup" ? spaceCards : getVisibleMarkSpaceCards(this.room, markCandidate.seatID, markCandidate.spellID);
			if (markCards.length === 0) return false;
			const handCandidate = {
				type: "player",
				seatID: toSeat,
				subZone: "hand",
				spellID: null
			};
			const markKey = createLocationCandidateKey(markCandidate);
			const handKey = createLocationCandidateKey(handCandidate);
			const hasStoredCandidates = markCards.some((card) => card.hasLocationCandidates());
			const previousGroup = hasStoredCandidates ? Array.from(this.room.constraintGroups.values()).find((group) => {
				const slots = group.expectedSlotsByLocation.get(markKey);
				return slots !== void 0 && slots.min === slots.max && markCards.every((card) => group.cards.has(card));
			}) : void 0;
			const sourceCount = previousGroup?.expectedSlotsByLocation.get(markKey)?.min ?? markCards.length;
			if (previousGroup ? sourceCount < count : !hasStoredCandidates && sourceCount <= count) return false;
			const slots = new Map(previousGroup?.expectedSlotsByLocation);
			const handState = previousGroup ? getConstraintSlotState(previousGroup.cards, handCandidate, {
				min: 0,
				max: 0
			}) : null;
			const previousHandSlots = slots.get(handKey) ?? {
				min: handState?.exactCards.length ?? 0,
				max: handState ? handState.exactCards.length + handState.candidateCards.length : 0
			};
			if (previousGroup || !hasStoredCandidates) {
				slots.set(markKey, {
					min: sourceCount - count,
					max: sourceCount - count
				});
				slots.set(handKey, {
					min: previousHandSlots.min + count,
					max: previousHandSlots.max + count
				});
			}
			if (!previousGroup) this.room.removeCardsFromConstraintGroups(markCards);
			markCards.forEach((card) => {
				const otherCandidates = card.locationCandidates.filter((candidate) => {
					const key = createLocationCandidateKey(candidate);
					return key !== markKey && key !== handKey;
				});
				card.setLocationCandidates([
					...otherCandidates,
					markCandidate,
					handCandidate
				], "markStoredToHandCandidates");
			});
			this.room.createConstraintGroup({
				id: previousGroup?.id,
				cards: markCards,
				candidateSeats: markCandidate.type === "popup" ? [toSeat] : Array.from(new Set([markCandidate.seatID, toSeat])),
				expectedSlotsByLocation: slots,
				known: previousGroup?.known ?? true,
				sourceEvent: sourceEvent ?? { type: "markStoredToHandCandidates" }
			});
			if (trackerLogger.enabled !== false) trackerLogger.info("标记或弹窗空间暗取，建立位置候选", {
				fromSeat,
				fromSpellID,
				toSeat,
				count,
				cardIDs: markCards.map((card) => card.id),
				markSlots: slots.get(markKey)?.min,
				handSlots: slots.get(handKey),
				locationCandidates: markCards.map((card) => card.locationCandidates.map((candidate) => createLocationCandidateKey(candidate)))
			});
			return true;
		}
		shouldMarkRandomHandToPublicCandidates(sourceSeat, targetSeat, toZone, unknownCount) {
			return sourceSeat !== null && targetSeat === null && toZone === "pile" && unknownCount > 0;
		}
		markRandomHandToPublicCandidates({ fromSeat, toZone, position, unknownCount, candidateSource }) {
			if (fromSeat === null) return [];
			const sourceCandidateCards = candidateSource ? candidateSource.cards.filter((card) => card.isKnown === true && card.location === "player" && card.subZone === "hand" && card.seats.has(fromSeat)) : getKnownHandCardsBySeat(this.room, fromSeat);
			if (candidateSource) this.invalidateHandTransferConstraintsForCards(candidateSource.cards, candidateSource.fromSeat, fromSeat);
			if (sourceCandidateCards.length === 0) return [];
			if (!isPublicZoneName(toZone)) return [];
			const candidate = createPublicCandidate(toZone, position, unknownCount);
			sourceCandidateCards.forEach((card) => card.addPublicCandidate(candidate));
			if (trackerLogger.enabled !== false) trackerLogger.info("手牌候选进入公共区", {
				fromSeat,
				toZone,
				position,
				unknownCount,
				cards: sourceCandidateCards.map((card) => ({
					id: card.id,
					name: card.name,
					seats: Array.from(card.seats),
					publicCandidates: card.publicCandidates
				}))
			});
			return sourceCandidateCards;
		}
		updatePublicCandidatesAfterUnknownPileReturn({ toZone, position, count }) {
			if (toZone !== "pile" || !(count > 0)) return;
			if (!isPublicZoneName(toZone)) return;
			const candidate = createPublicCandidate(toZone, position, count);
			this.room.ambiguousKnownIndex.getPublicCandidateCards().filter((card) => card.publicCandidates?.some((item) => item.zone === "pile" && item.position === "top")).forEach((card) => {
				if (candidate.position === "top") card.removePublicCandidates((item) => item.zone === "pile" && item.position === "top");
				card.addPublicCandidate(candidate);
			});
		}
		propagatePublicCandidatesToHand({ fromZone, fromPosition, toZone, targetSeat, subZone, count, sourceEvent }) {
			const position = normalizePublicPosition(fromPosition);
			if (fromZone !== "pile" || toZone !== "player" || subZone !== "hand" || targetSeat === null || !(count > 0) || !PAIDUI_POSITIONS.includes(position)) return [];
			const affectedCards = this.room.ambiguousKnownIndex.getPublicCandidateCards().filter((card) => !this.room.pileOrder.tracks(card.id) && card.publicCandidates?.some((candidate) => candidate.zone === fromZone && candidate.position === position));
			if (affectedCards.length === 0) return [];
			const targetHandCandidate = {
				type: "player",
				seatID: Number(targetSeat),
				subZone: "hand",
				spellID: null
			};
			affectedCards.forEach((card) => {
				const nextPublicLocationCandidates = card.publicCandidates.flatMap((candidate) => {
					if (candidate.zone !== fromZone || candidate.position !== position) return [candidate];
					const candidateCount = candidate.count;
					if (typeof candidateCount !== "number") return [candidate];
					if (count >= candidateCount) return [];
					return [createPublicCandidate(candidate.zone, fromPosition, candidateCount - count)];
				}).map((candidate) => fromPublicCandidate(candidate)).filter((candidate) => Boolean(candidate));
				const retainedLocationCandidates = card.locationCandidates.filter((candidate) => candidate.type !== "public" || candidate.zone !== fromZone || candidate.position !== position);
				card.setLocationCandidates([
					...retainedLocationCandidates,
					...nextPublicLocationCandidates,
					targetHandCandidate
				], "publicCandidatesToHand");
			});
			this.room.createConstraintGroup({
				cards: affectedCards,
				candidateSeats: Array.from(new Set(affectedCards.flatMap((card) => Array.from(card.seats)))),
				expectedSlotsByLocation: new Map([[createLocationCandidateKey(targetHandCandidate), Math.min(count, affectedCards.length)]]),
				known: true,
				sourceEvent: sourceEvent ?? { type: "publicCandidatesToHand" }
			});
			if (trackerLogger.enabled !== false) trackerLogger.info("公共候选进入手牌", {
				fromZone,
				position,
				targetSeat,
				count,
				cards: affectedCards.map((card) => ({
					id: card.id,
					name: card.name,
					seats: Array.from(card.seats),
					publicCandidates: card.publicCandidates
				}))
			});
			return affectedCards;
		}
		invalidateHandTransferConstraintsForCards(cards, fromSeat, targetSeat) {
			const cardSet = new Set(cards);
			const affectedSeats = new Set([Number(fromSeat), Number(targetSeat)]);
			let changed = false;
			this.room.constraintGroups.forEach((group, groupID) => {
				let hasMatchingCard = false;
				for (const card of group.cards) {
					if (!cardSet.has(card)) continue;
					hasMatchingCard = true;
					break;
				}
				if (!hasMatchingCard) return;
				let groupChanged = false;
				affectedSeats.forEach((seatID) => {
					Array.from(group.expectedSlotsByLocation.keys()).filter((key) => {
						const location = group.getExpectedLocation(key);
						return location?.type === "player" && location.seatID === seatID && location.subZone === "hand";
					}).forEach((key) => {
						if (group.expectedSlotsByLocation.delete(key)) groupChanged = true;
					});
				});
				if (!groupChanged) return;
				if (group.expectedSlotsByLocation.size === 0) this.room.constraintGroups.delete(groupID);
				changed = true;
			});
			if (changed) this.room.markConstraintGroupsDirty("invalidateHandTransferConstraintsForCards");
		}
	};
	function getVisibleMarkSpaceCards(room, seatID, spellID) {
		const markKey = createLocationCandidateKey({
			type: "player",
			seatID,
			subZone: "mark",
			spellID
		});
		return room.refreshPlayerSnapshot().filter((card) => card.location === "player" && card.isKnown === true && card.suspended !== true && card.getPossibleLocations().some((candidate) => createLocationCandidateKey(candidate) === markKey));
	}
	function hasRandomHandTransferRoute(sourceSeat, targetSeat, count) {
		return count > 0 && sourceSeat !== null && targetSeat !== null && sourceSeat !== targetSeat;
	}
	function isHiddenMarkMove(context) {
		return getMoveZone(context.to) === "player" && getMoveSubZone(context.to) === "mark" && getMoveSubZone(context.from) === "hand" && context.knownIDs.length === 0 && context.unknownCount > 0 && context.sourceHandSeat !== null && getMoveTargetSeats(context.to).length === 1;
	}
	var EQUIPMENT_MARK_CONTAINER_BY_MARK_SPELL_ID = new Map([{
		equipmentCardID: 161,
		markSpellID: 700
	}].map((container) => [container.markSpellID, container]));
	function getEquipmentMarkContainerByMarkSpellID(spellID) {
		return EQUIPMENT_MARK_CONTAINER_BY_MARK_SPELL_ID.get(spellID) ?? null;
	}
	function createEquipmentContainerLocationCandidate(spellID) {
		const container = getEquipmentMarkContainerByMarkSpellID(spellID);
		if (!container) return null;
		return {
			type: "container",
			containerType: "equipment",
			cardID: container.equipmentCardID,
			spellID: container.markSpellID
		};
	}
	function resolveEquipmentContainerLocationCandidates(candidate, cardIndex, observedMarkSeat) {
		const normalized = normalizeLocationCandidate(candidate);
		if (normalized?.type !== "container" || normalized.containerType !== "equipment") return [];
		const equipment = cardIndex.get(normalized.cardID);
		if (equipment?.location !== "player" || equipment.subZone !== "equip") return [];
		const markSeat = (normalized.spellID === null ? null : getEquipmentMarkContainerByMarkSpellID(normalized.spellID))?.equipmentCardID === normalized.cardID ? observedMarkSeat : null;
		return (markSeat !== null && markSeat !== void 0 ? [markSeat] : Array.from(equipment.seats)).map((seatID) => ({
			type: "player",
			seatID,
			subZone: "mark",
			spellID: normalized.spellID
		}));
	}
	function getEquipmentMarkSeatChange(context, markSpellID = getMoveMarkSpellID(context.to)) {
		if (markSpellID == null || context.to.type !== "player" || context.to.subZone !== "mark" || getMoveMarkSpellID(context.to) !== markSpellID) return null;
		const container = getEquipmentMarkContainerByMarkSpellID(markSpellID);
		if (!container) return null;
		const targetSeat = context.to.seatID;
		const sourceSpellID = getMoveMarkSpellID(context.from);
		const transferFromSeat = getMoveSubZone(context.from) === "mark" && sourceSpellID === getMoveMarkSpellID(context.to) && getMoveSeat(context.from) !== null && getMoveSeat(context.from) !== targetSeat ? getMoveSeat(context.from) : null;
		return {
			markSpellID: container.markSpellID,
			targetSeat,
			transferFromSeat
		};
	}
	function getEquipmentMarkRecordKey(sourceSeat, spellID) {
		if (spellID === null) return null;
		const container = getEquipmentMarkContainerByMarkSpellID(spellID);
		return container ? `${sourceSeat}:muniu:${container.equipmentCardID}` : null;
	}
	function getObservedEquipmentMarkSnapshot(context) {
		if (context.to.type !== "player" || context.from.type !== "player" || context.from.subZone !== "mark" || context.to.subZone !== "mark" || context.unknownCount !== 0 || context.knownIDs.length !== context.cardCount) return null;
		const markSpellID = getMoveMarkSpellID(context.from);
		if (markSpellID == null) return null;
		const container = getEquipmentMarkContainerByMarkSpellID(markSpellID);
		if (!container) return null;
		const observedSeat = context.to.seatID;
		return {
			markSpellID: container.markSpellID,
			observedSeat
		};
	}
	var EquipmentMarks = class {
		room;
		readState;
		refreshProjection;
		constructor(room, readState, refreshProjection) {
			this.room = room;
			this.readState = readState;
			this.refreshProjection = refreshProjection;
		}
		resolveEquipmentContainerLocationCandidates(candidate) {
			return resolveEquipmentContainerLocationCandidates(candidate, this.room.cardIndex, this.room.readSkillState(HIDDEN_MARK_STATE_KEY)?.muniuMarkSeat);
		}
		handleMuniuMarkMove(context) {
			if (context.cardCount <= 0) return false;
			const seatChange = getEquipmentMarkSeatChange(context);
			if (!seatChange) return false;
			const { markSpellID, targetSeat, transferFromSeat } = seatChange;
			const state = this.readState();
			if (state.muniuMarkSeat !== targetSeat) {
				state.muniuMarkSeat = targetSeat;
				this.room.markConstraintGroupsDirty("muniu:markSeat");
			}
			if (transferFromSeat === null) return false;
			this.moveMuniuMarkSpace(markSpellID, transferFromSeat, targetSeat);
			context.skipUnknownMovement = true;
			return true;
		}
		moveMuniuMarkSpace(spellID, fromSeat, targetSeat) {
			const records = Array.from(this.readState().records.values()).filter((record) => record.spellID === spellID && record.targetSeat === fromSeat);
			records.forEach((record) => this.retargetMuniuRecord(record, targetSeat));
			const movedMarkCardIDs = [];
			this.room.refreshPlayerSnapshot().forEach((card) => {
				if (card.subZone !== "mark" || card.spellID !== spellID || !card.seats.has(fromSeat) || card.hasLocationCandidates()) return;
				card.setSeats([targetSeat], "moveMuniuMarkSpace");
				movedMarkCardIDs.push(card.id);
			});
			if (records.length > 0 || movedMarkCardIDs.length > 0) {
				if (trackerLogger.enabled !== false) trackerLogger.info("木牛流马内部牌按标记空间协议迁移", {
					spellID,
					fromSeat,
					targetSeat,
					movedMarkCardIDs,
					retargetedRecordIDs: records.map((record) => record.id)
				});
			}
		}
		retargetMuniuRecord(record, targetSeat) {
			if (record.spellID === null) return false;
			if (!getEquipmentMarkContainerByMarkSpellID(record.spellID)) return false;
			if (targetSeat === record.targetSeat) return false;
			const previousTargetSeat = record.targetSeat;
			record.targetSeat = targetSeat;
			record.placeholderCards.forEach((card) => {
				if (card.location === "player" && card.subZone === "mark" && card.spellID === record.spellID) card.bindCandidates([targetSeat], "mark", record.spellID, { known: false });
			});
			this.refreshProjection(record);
			if (trackerLogger.enabled !== false) trackerLogger.info("木牛流马暗标记账本更新承载座位", {
				recordID: record.id,
				sourceSeat: record.sourceSeat,
				previousTargetSeat,
				targetSeat,
				candidateCardIDs: Array.from(record.cards, (card) => card.id)
			});
			return true;
		}
	};
	var HiddenMarkStore = class {
		room;
		constructor(room) {
			this.room = room;
		}
		readState() {
			return this.room.readSkillState(HIDDEN_MARK_STATE_KEY);
		}
		createRecord(id, input) {
			const records = this.getHiddenMarkState().records;
			const existing = records.get(id);
			if (existing) return existing;
			const record = {
				...input,
				id,
				groupID: "hidden_mark_" + id,
				cards: new Set(),
				placeholderCards: new Set(),
				hiddenCount: 0,
				knownMarkMin: 0,
				knownMarkMax: 0,
				confirmedHandCards: new Set(),
				confirmedMarkCards: new Set()
			};
			records.set(id, record);
			return record;
		}
		visitRecords(visit) {
			const state = this.readState();
			if (!state) return;
			for (const record of Array.from(state.records.values())) {
				if (state.records.get(record.id) !== record) continue;
				visit(record);
			}
		}
		getHiddenMarkState() {
			return this.room.ensureSkillState(HIDDEN_MARK_STATE_KEY, () => {
				return {
					records: new Map(),
					muniuMarkSeat: null
				};
			});
		}
		setHiddenMarkConfirmation(record, card, subZone) {
			if (subZone === "hand" && record.confirmedMarkCards.has(card)) return;
			const confirmed = subZone === "hand" ? record.confirmedHandCards : record.confirmedMarkCards;
			(subZone === "hand" ? record.confirmedMarkCards : record.confirmedHandCards).delete(card);
			confirmed.add(card);
		}
		removeHiddenMarkConstraint(record) {
			if (this.room.constraintGroups.delete(record.groupID)) this.room.markConstraintGroupsDirty("hiddenMark:removeConstraint");
		}
		settleHiddenMarkRecord(record, reason) {
			if (record.confirmedHandCards.size + record.confirmedMarkCards.size < record.cards.size) return;
			this.removeHiddenMarkConstraint(record);
			this.getHiddenMarkState().records.delete(record.id);
		}
	};
	function createHiddenMarkTargetLocationCandidate({ spellID, targetSeat }) {
		return (spellID === null ? null : createEquipmentContainerLocationCandidate(spellID)) ?? {
			type: "player",
			seatID: targetSeat,
			subZone: "mark",
			spellID
		};
	}
	var HiddenMarkPlaceholders = class {
		room;
		store;
		recordsByPlaceholder = new WeakMap();
		constructor(room, store) {
			this.room = room;
			this.store = store;
		}
		trackPlaceholder(record, card) {
			record.placeholderCards.add(card);
			const records = this.recordsByPlaceholder.get(card) ?? new Set();
			records.add(record);
			this.recordsByPlaceholder.set(card, records);
		}
		moveHiddenMarkPlaceholders(context, record) {
			const count = context.unknownCount;
			if (count <= 0) return [];
			const placeholderCards = takeUnknownCardsFromPlayer(this.room, record.sourceSeat, count, "hand");
			if (placeholderCards.length === 0) return [];
			this.room.removeCardsFromConstraintGroups(placeholderCards);
			placeholderCards.forEach((card) => {
				card.bindCandidates([record.targetSeat], "mark", record.spellID, { known: false });
				this.trackPlaceholder(record, card);
			});
			context.movedUnknownCards.push(...placeholderCards);
			if (trackerLogger.enabled !== false) trackerLogger.debug("手牌暗置标记区占位移动", {
				sourceSeat: record.sourceSeat,
				targetSeat: record.targetSeat,
				spellID: record.spellID,
				requestedCount: count,
				placeholderCardIDs: placeholderCards.map((card) => card.id)
			});
			return placeholderCards;
		}
		findHiddenMarkSourcePlaceholder(card, sourceCards) {
			const state = this.store.readState();
			if (!state) return null;
			for (const record of state.records.values()) {
				if (!record.cards.has(card)) continue;
				const placeholder = sourceCards.find((sourceCard) => record.placeholderCards.has(sourceCard));
				if (placeholder) return placeholder;
			}
			return null;
		}
		removeHiddenMarkPlaceholder(card) {
			const records = this.recordsByPlaceholder.get(card);
			if (!records) return;
			records.forEach((record) => record.placeholderCards.delete(card));
			this.recordsByPlaceholder.delete(card);
		}
		clearHiddenMarkPlaceholdersForObservedSnapshot(record, observedCards) {
			const clearedPlaceholderIDs = [];
			const placeholderCards = Array.from(record.placeholderCards ?? []);
			if (placeholderCards.length === 0) return clearedPlaceholderIDs;
			placeholderCards.forEach((card) => {
				record.placeholderCards.delete(card);
				this.removeHiddenMarkPlaceholder(card);
				if (observedCards.has(card)) return;
				if (!(card.location === "player" && card.subZone === "mark" && card.spellID === record.spellID)) return;
				this.room.removeCardsFromConstraintGroups([card]);
				const placeholderCardID = card.id;
				this.room.identity.releaseUnknownPlaceholderToOutside(card, "clearHiddenMarkPlaceholdersForObservedSnapshot");
				clearedPlaceholderIDs.push(placeholderCardID);
			});
			return clearedPlaceholderIDs;
		}
		materializeUnlocatedIdentitiesOntoMarkPlaceholders(record, identityIDs, reason) {
			const materialized = [];
			const pendingIDs = getPositiveIDs(identityIDs).filter((id) => !this.room.cardIndex.has(id) && this.room.unlocatedIdentities.has(id));
			if (pendingIDs.length === 0) return materialized;
			const placeholders = Array.from(record.placeholderCards ?? []).filter((card) => isLiveHiddenMarkPlaceholder(card, record));
			pendingIDs.forEach((cardID) => {
				const placeholder = placeholders.shift();
				if (!placeholder) return;
				const previousEntityID = placeholder.entityID;
				const resolved = this.room.materialize(cardID, placeholder);
				if (!resolved) return;
				record.placeholderCards.delete(placeholder);
				this.removeHiddenMarkPlaceholder(placeholder);
				record.cards.add(resolved);
				record.confirmedHandCards.delete(resolved);
				materialized.push({
					cardID,
					placeholderEntityID: previousEntityID
				});
			});
			if (materialized.length > 0) {
				if (trackerLogger.enabled !== false) trackerLogger.info("暗置标记占位物化未定位身份", {
					reason,
					spellID: record.spellID,
					sourceSeat: record.sourceSeat,
					targetSeat: record.targetSeat,
					materialized,
					remainingPlaceholderCount: record.placeholderCards.size,
					remainingPendingIDs: pendingIDs.filter((id) => !this.room.cardIndex.has(id))
				});
			}
			return materialized;
		}
		reconcileMarkSpace(record, reason) {
			const livePlaceholders = Array.from(record.placeholderCards ?? []).filter((card) => isLiveHiddenMarkPlaceholder(card, record));
			const confirmedMarkSlotUsers = Array.from(record.confirmedMarkCards).filter((card) => this.occupiesHiddenMarkSlot(card, record)).length;
			const overflow = livePlaceholders.length + confirmedMarkSlotUsers - record.hiddenCount;
			if (overflow <= 0) return false;
			const recycledPlaceholderEntityIDs = [];
			const evictCount = Math.min(overflow, livePlaceholders.length);
			if (evictCount <= 0) {
				if (trackerLogger.enabled !== false) trackerLogger.warn("mark 空间守恒溢出但无可回收占位", {
					reason,
					spellID: record.spellID,
					sourceSeat: record.sourceSeat,
					targetSeat: record.targetSeat,
					hiddenCount: record.hiddenCount,
					confirmedMarkSlotUsers,
					overflow
				});
				return false;
			}
			for (let index = 0; index < evictCount; index += 1) {
				const placeholder = livePlaceholders[index];
				record.placeholderCards.delete(placeholder);
				this.removeHiddenMarkPlaceholder(placeholder);
				this.room.removeCardsFromConstraintGroups([placeholder]);
				placeholder.bindCandidates([record.sourceSeat], "hand", null, { known: false });
				recycledPlaceholderEntityIDs.push(placeholder.entityID);
			}
			if (trackerLogger.enabled !== false) trackerLogger.debug("mark 空间守恒回收溢出匿名占位", {
				reason,
				spellID: record.spellID,
				sourceSeat: record.sourceSeat,
				targetSeat: record.targetSeat,
				hiddenCount: record.hiddenCount,
				confirmedMarkSlotUsers,
				overflow,
				recycledPlaceholderEntityIDs,
				remainingPlaceholderCount: record.placeholderCards.size
			});
			return true;
		}
		occupiesHiddenMarkSlot(card, record) {
			if (!(card.id > 0)) return false;
			if (card.location === "player" && card.subZone === "mark" && card.spellID === record.spellID) return true;
			const candidate = createHiddenMarkTargetLocationCandidate(record);
			return candidate.type === "container" && card.hasLocationCandidate(candidate);
		}
		replaceHiddenMarkPlaceholder(previousCard, nextCard) {
			const state = this.store.readState();
			const records = this.recordsByPlaceholder.get(previousCard);
			if (!state || !records) return;
			records.forEach((record) => {
				if (record.placeholderCards.delete(previousCard) && state.records.get(record.id) === record) this.trackPlaceholder(record, nextCard);
			});
			this.recordsByPlaceholder.delete(previousCard);
		}
	};
	function isLiveHiddenMarkPlaceholder(card, record) {
		return card.isAnonymous && card.location === "player" && card.subZone === "mark" && card.spellID === record.spellID;
	}
	var HiddenMarkResolver = class {
		room;
		store;
		placeholders;
		retargetRecord;
		constructor(room, store, placeholders, retargetRecord) {
			this.room = room;
			this.store = store;
			this.placeholders = placeholders;
			this.retargetRecord = retargetRecord;
		}
		retargetMuniuRecord(record, targetSeat) {
			return this.retargetRecord(record, targetSeat);
		}
		finishRecord(record, reason) {
			this.applyHiddenMarkProjection(record);
			this.store.settleHiddenMarkRecord(record, reason);
		}
		getHiddenMarkLocationCandidates(card, record) {
			const targetCandidate = createHiddenMarkTargetLocationCandidate(record);
			const targetCandidateKey = createLocationCandidateKey(targetCandidate);
			const locationCandidates = [];
			const locationCandidateKeys = new Set();
			const appendCandidate = (candidate) => {
				const key = createLocationCandidateKey(candidate);
				if (!key || key === targetCandidateKey || locationCandidateKeys.has(key)) return;
				locationCandidateKeys.add(key);
				locationCandidates.push(candidate);
			};
			getCardPlayerLocationCandidates(card).filter((candidate) => !(candidate.subZone === "mark" && candidate.spellID === record.spellID && (targetCandidate.type === "container" || candidate.seatID !== record.targetSeat))).forEach((candidate) => appendCandidate(candidate));
			card.locationCandidates.filter((candidate) => candidate.type !== "player").forEach((candidate) => appendCandidate(candidate));
			return [...locationCandidates, targetCandidate];
		}
		canCreateHiddenMarkConstraint(record, candidateLists) {
			const targetCandidateKey = createLocationCandidateKey(createHiddenMarkTargetLocationCandidate(record));
			return candidateLists.every((candidates) => candidates.every((candidate) => candidate.type === "player" && candidate.seatID === record.sourceSeat && candidate.subZone === "hand" && candidate.spellID === null || createLocationCandidateKey(candidate) === targetCandidateKey));
		}
		applyHiddenMarkProjection(record) {
			const activeCards = Array.from(record.cards).filter((card) => card.location === "player" && card.isKnown === true && !record.confirmedHandCards.has(card) && !record.confirmedMarkCards.has(card));
			if (activeCards.length === 0) {
				this.store.removeHiddenMarkConstraint(record);
				return false;
			}
			let changed = false;
			const candidateLists = activeCards.map((card) => this.getHiddenMarkLocationCandidates(card, record));
			const canCreateConstraint = this.canCreateHiddenMarkConstraint(record, candidateLists);
			activeCards.forEach((card, index) => {
				card.confirmKnown();
				changed = card.setLocationCandidates(candidateLists[index], "hiddenMark:projection") || changed;
			});
			return this.syncHiddenMarkConstraint(record, activeCards, canCreateConstraint) || changed;
		}
		syncHiddenMarkConstraint(record, activeCards, canCreateConstraint) {
			if (!canCreateConstraint) {
				this.store.removeHiddenMarkConstraint(record);
				return false;
			}
			const remainingMarkMin = Math.max(0, Math.min(activeCards.length, record.knownMarkMin - record.confirmedMarkCards.size));
			const remainingMarkMax = Math.max(0, Math.min(activeCards.length, record.knownMarkMax - record.confirmedMarkCards.size));
			const handCandidate = {
				type: "player",
				seatID: record.sourceSeat,
				subZone: "hand",
				spellID: null
			};
			const markCandidate = createHiddenMarkTargetLocationCandidate(record);
			this.store.removeHiddenMarkConstraint(record);
			this.room.createConstraintGroup({
				id: record.groupID,
				cards: activeCards,
				candidateSeats: Array.from(new Set([record.sourceSeat, record.targetSeat])),
				expectedSlotsByLocation: new Map([[createLocationCandidateKey(handCandidate), {
					min: activeCards.length - remainingMarkMax,
					max: activeCards.length - remainingMarkMin
				}], [createLocationCandidateKey(markCandidate), {
					min: remainingMarkMin,
					max: remainingMarkMax
				}]]),
				known: true,
				sourceEvent: record.sourceEvent
			});
			return true;
		}
		bindConfirmedMarkCardToMarkSpace(record, card, reason, exact = false) {
			if (!(card.id > 0)) return false;
			const candidate = createHiddenMarkTargetLocationCandidate(record);
			let changed = false;
			card.confirmKnown();
			if (candidate.type === "container") {
				const candidates = exact ? [candidate] : card.hasLocationCandidate(candidate) ? card.locationCandidates : [...card.locationCandidates, candidate];
				changed = card.setLocationCandidates(candidates, reason) || changed;
			} else if (exact || card.subZone !== "mark" || card.spellID !== record.spellID) changed = card.resolveLocationCandidate(candidate, reason) || changed;
			changed = this.placeholders.reconcileMarkSpace(record, reason) || changed;
			return changed;
		}
		resolveHiddenMarkCandidatesFromFullHandReveal(context) {
			if (!this.store.readState()?.records?.size) return false;
			const seat = context.sourceHandSeat;
			if (seat === null || getMoveSubZone(context.from) !== "hand") return false;
			if (!(context.sourceHandTotalObserved && context.unknownCount === 0 && context.knownIDs.length > 0 && context.knownIDs.length === context.cardCount && context.cardCount === context.sourceHandTotalBefore)) return false;
			const revealedIDs = new Set(context.knownIDs);
			let changed = false;
			this.store.visitRecords((record) => {
				if (record.sourceSeat !== seat) return;
				if (record.confirmedMarkCards.size >= record.knownMarkMax) return;
				const strandedCandidates = Array.from(record.cards).filter((card) => {
					if (!(card.id > 0)) return false;
					if (revealedIDs.has(card.id)) return false;
					if (record.confirmedMarkCards.has(card)) return false;
					if (card.location !== "player" || !card.seats.has(seat)) return false;
					const handCandidates = getCardPlayerLocationCandidates(card);
					return card.subZone === "hand" || handCandidates.some((candidate) => candidate.seatID === seat && candidate.subZone === "hand");
				});
				strandedCandidates.forEach((card) => {
					if (record.confirmedMarkCards.size >= record.knownMarkMax) return;
					this.store.setHiddenMarkConfirmation(record, card, "mark");
					this.bindConfirmedMarkCardToMarkSpace(record, card, "hiddenMark:fullHandReveal", true);
					changed = true;
				});
				if (strandedCandidates.length > 0) changed = this.placeholders.reconcileMarkSpace(record, "hiddenMark:fullHandReveal") || changed;
				this.finishRecord(record, "fullHandReveal");
				return false;
			});
			return changed;
		}
		resolveHiddenMarkCandidateFromMove(card, context) {
			if (!this.store.readState()?.records?.size) return false;
			let changed = false;
			this.store.visitRecords((record) => {
				if (!record.cards.has(card)) return;
				if (getMoveSubZone(context.from) === "mark") {
					const moveSpellID = getMoveMarkSpellID(context.from);
					const seatChange = getEquipmentMarkSeatChange(context, moveSpellID);
					const moveMarkSeat = seatChange ? seatChange.targetSeat : getMoveSeat(context.from) ?? record.targetSeat;
					if (moveSpellID !== record.spellID) return;
					if (moveMarkSeat !== record.targetSeat) {
						if (record.spellID === null) return;
						if (!getEquipmentMarkContainerByMarkSpellID(record.spellID)) return;
						this.retargetMuniuRecord(record, moveMarkSeat);
					}
					this.store.setHiddenMarkConfirmation(record, card, "mark");
					changed = this.bindConfirmedMarkCardToMarkSpace(record, card, "hiddenMark:confirmedMark", true) || changed;
				} else if (getMoveSubZone(context.from) === "hand") {
					const moveHandSeat = getMoveSeat(context.from) !== null ? getMoveSeat(context.from) : record.sourceSeat;
					if (moveHandSeat !== record.sourceSeat) return;
					const candidate = {
						type: "player",
						seatID: moveHandSeat,
						subZone: "hand",
						spellID: null
					};
					this.store.setHiddenMarkConfirmation(record, card, "hand");
					if (card.hasLocationCandidate(candidate)) changed = card.resolveLocationCandidate(candidate, "hiddenMark:confirmedHand") || changed;
				}
				this.finishRecord(record, "move");
				return false;
			});
			return changed;
		}
		resolveHiddenMarkCandidatesFromObservedMarkSnapshot(context) {
			if (!this.store.readState()?.records?.size) return false;
			const snapshot = getObservedEquipmentMarkSnapshot(context);
			if (!snapshot || context.cardCount <= 0) return false;
			const { markSpellID, observedSeat } = snapshot;
			let changed = false;
			const observedCards = new Set(context.knownCards);
			const observedCardIDs = new Set(context.knownIDs);
			const resolvedHandCardIDs = [];
			const clearedPlaceholderIDs = [];
			this.store.visitRecords((record) => {
				if (record.spellID !== markSpellID) return;
				const targetCandidate = createHiddenMarkTargetLocationCandidate(record);
				if (targetCandidate.type !== "container") return;
				if (record.targetSeat !== observedSeat) changed = this.retargetMuniuRecord(record, observedSeat) || changed;
				const materialized = this.placeholders.materializeUnlocatedIdentitiesOntoMarkPlaceholders(record, context.knownIDs, "hiddenMark:observedContainerSnapshot");
				if (materialized.length > 0) {
					materialized.forEach(({ cardID }) => {
						const card = this.room.cardIndex.get(cardID);
						if (card) {
							observedCards.add(card);
							record.cards.add(card);
						}
					});
					changed = true;
				}
				const clearedRecordPlaceholderIDs = this.placeholders.clearHiddenMarkPlaceholdersForObservedSnapshot(record, observedCards);
				if (clearedRecordPlaceholderIDs.length > 0) {
					clearedPlaceholderIDs.push(...clearedRecordPlaceholderIDs);
					changed = true;
				}
				context.knownIDs.forEach((cardID) => {
					const card = this.room.cardIndex.get(cardID);
					if (!card) return;
					if (!record.cards.has(card) && !materialized.some((item) => item.cardID === cardID)) return;
					record.cards.add(card);
					if (record.confirmedMarkCards.has(card)) return;
					this.store.setHiddenMarkConfirmation(record, card, "mark");
					changed = this.bindConfirmedMarkCardToMarkSpace(record, card, "hiddenMark:observedContainerSnapshot:mark") || changed;
				});
				record.cards.forEach((card) => {
					if (observedCards.has(card) || observedCardIDs.has(card.id) || record.confirmedMarkCards.has(card)) return;
					this.store.setHiddenMarkConfirmation(record, card, "hand");
					if (card.hasLocationCandidate(targetCandidate)) {
						changed = card.removeLocationCandidate(targetCandidate, "hiddenMark:observedContainerSnapshot") || changed;
						resolvedHandCardIDs.push(card.id);
					}
				});
				this.finishRecord(record, "observedContainerSnapshot");
				return false;
			});
			return changed;
		}
	};
	var RoomMovementHiddenMarks = class {
		room;
		store;
		placeholders;
		equipment;
		resolver;
		constructor(room) {
			this.room = room;
			this.store = new HiddenMarkStore(room);
			this.placeholders = new HiddenMarkPlaceholders(room, this.store);
			this.equipment = new EquipmentMarks(room, () => this.store.getHiddenMarkState(), (record) => {
				this.store.removeHiddenMarkConstraint(record);
				this.resolver.applyHiddenMarkProjection(record);
			});
			this.resolver = new HiddenMarkResolver(room, this.store, this.placeholders, (record, seat) => this.equipment.retargetMuniuRecord(record, seat));
		}
		getKnownHandCandidatesForHiddenMark(sourceSeat) {
			return this.room.refreshPlayerSnapshot().filter((card) => card.isKnown === true && card.suspended !== true && card.seats.has(sourceSeat) && (card.subZone === "hand" && !card.locationCandidates.some((candidate) => candidate.type === "player") || card.hasLocationCandidate({
				type: "player",
				seatID: sourceSeat,
				subZone: "hand",
				spellID: null
			})));
		}
		handleHiddenMarkMove(context) {
			if (!isHiddenMarkMove(context)) return false;
			const sourceSeat = context.sourceHandSeat;
			const targetSeat = getMoveTargetSeats(context.to)[0];
			const candidateCards = this.getKnownHandCandidatesForHiddenMark(sourceSeat);
			if (candidateCards.length === 0) return false;
			const spellID = getMoveMarkSpellID(context.to) ?? null;
			const recordKey = getEquipmentMarkRecordKey(sourceSeat, spellID) ?? [
				sourceSeat,
				targetSeat,
				spellID ?? "none"
			].join(":");
			const record = this.store.createRecord(recordKey, {
				sourceSeat,
				targetSeat,
				spellID,
				sourceEvent: context.sourceEvent ?? { type: "hiddenMarkCandidates" }
			});
			this.equipment.retargetMuniuRecord(record, targetSeat);
			candidateCards.forEach((card) => {
				record.cards.add(card);
				record.confirmedHandCards.delete(card);
			});
			const knownMarkMin = Math.max(0, context.unknownCount - context.sourceHandUnknownCount);
			const knownMarkMax = Math.min(context.unknownCount, candidateCards.length);
			record.hiddenCount += context.unknownCount;
			record.knownMarkMin += knownMarkMin;
			record.knownMarkMax += knownMarkMax;
			record.sourceEvent = context.sourceEvent ?? record.sourceEvent;
			context.skipUnknownMovement = true;
			this.resolver.applyHiddenMarkProjection(record);
			this.placeholders.moveHiddenMarkPlaceholders(context, record);
			return true;
		}
	};
	function restorePublicSourceSlot(room, card, placeholder, oldLocation, keepPreviousPosition = false) {
		const zone = room.zones.get(oldLocation);
		const oldZoneCardCount = zone?.cards.length ?? null;
		const oldZoneHasKnownCard = zone?.cards.includes(card) ?? false;
		if (oldLocation === "suspended") {
			placeholder.id;
			room.identity.releaseUnknownPlaceholderToOutside(placeholder, "restoreUnknownPlaceholderToPreviousPublicLocation:suspended");
			return;
		}
		if (zone) {
			if (keepPreviousPosition) {
				placeholder.moveToPublicZone(oldLocation);
				zone.replaceCard(card, placeholder);
				return;
			}
			zone.removeCard(card);
			if (oldLocation === "pile") insertUnknownPlaceholderIntoPile(zone, placeholder);
			else zone.add(placeholder, POSITION_TOP);
			return;
		}
		const placeholderCardID = placeholder.id;
		const releasedIdentityID = room.identity.releaseUnknownPlaceholderToOutside(placeholder, "restoreUnknownPlaceholderToPreviousPublicLocation:missingZone");
		if (trackerLogger.enabled !== false) trackerLogger.warn("占位置换未回补公共区，已将占位移出追踪区", {
			knownCardID: card.id,
			placeholderCardID,
			releasedIdentityID,
			oldLocation,
			keepPreviousPosition,
			oldZoneCardCount,
			oldZoneCardCountAfter: null,
			oldZoneHasKnownCard
		});
	}
	function insertUnknownPlaceholderIntoPile(zone, placeholder) {
		const pileCards = zone.cards;
		let knownTopCount = 0;
		for (let i = pileCards.length - 1; i >= 0; i -= 1) if (pileCards[i]?.isKnown === true) knownTopCount += 1;
		else break;
		if (knownTopCount === 0 || knownTopCount === pileCards.length) {
			zone.add(placeholder, POSITION_TOP);
			return;
		}
		const knownTopCards = zone.remove(knownTopCount, POSITION_TOP);
		zone.add(placeholder, POSITION_TOP);
		zone.add([...knownTopCards].reverse(), POSITION_TOP);
	}
	var RoomMovementSources = class {
		room;
		hiddenMarks;
		constructor(room, hiddenMarks) {
			this.room = room;
			this.hiddenMarks = hiddenMarks;
		}
		takeCardsFromPublicZone(count, zoneID = "pile", position = POSITION_TOP) {
			return this.room.getPublicZone(zoneID)?.remove(count, position) ?? [];
		}
		takeSpecificSourceCards(cards = [], count, fallback = {}) {
			const uniqueCards = Array.from(new Set(cards)).filter(Boolean).slice(0, count);
			uniqueCards.forEach((card) => {
				this.room.zones.forEach((zone) => zone.removeCard(card));
			});
			removePopupSpaceCards(this.room, uniqueCards);
			if (uniqueCards.length >= count) return uniqueCards;
			const selected = new Set(uniqueCards);
			const fallbackCards = fallback.anonymousFallback ? this.room.createExternalCards([], count - uniqueCards.length) : this.takeCardsFromPublicZone(count - uniqueCards.length, fallback.fromZone, fallback.fromPosition);
			return [...uniqueCards, ...fallbackCards.filter((card) => !selected.has(card))];
		}
		takeKnownCardsFromPlayerSubZone(seatID, count, subZone = "hand", spellID) {
			const playerCards = [];
			if (!(count > 0)) return playerCards;
			const markSpellIDs = subZone === "mark" && spellID != null ? [spellID] : [];
			for (const card of this.room.refreshPlayerSnapshot()) {
				if (card.subZone !== subZone || card.seats.has(seatID) !== true || card.isKnown !== true || card.suspended === true || card.locationCandidates.some((candidate) => candidate.type === "player")) continue;
				if (subZone === "mark" && markSpellIDs.length > 0) {
					if (card.spellID === null || !markSpellIDs.includes(card.spellID)) continue;
				}
				playerCards.push(card);
				if (playerCards.length >= count) break;
			}
			return playerCards;
		}
		getSourceSpellID(context) {
			return getMoveMarkSpellID(context.from);
		}
		resolveStoredSourceCandidate(card, context) {
			const fromSeat = getMoveSeat(context.from);
			const fromSubZone = getMoveSubZone(context.from);
			const sourceSpellID = this.getSourceSpellID(context);
			if (getMoveZone(context.from) === "popup") {
				const candidate = {
					type: "popup",
					spaceID: getPopupSpaceID(context.from)
				};
				if (card.hasLocationCandidate(candidate)) return card.resolveLocationCandidate(candidate, "move:sourcePopup");
				return false;
			}
			if (fromSeat === null || fromSeat === void 0 || Number.isNaN(fromSeat) || !fromSubZone) return false;
			const candidate = {
				type: "player",
				seatID: fromSeat,
				subZone: fromSubZone,
				spellID: fromSubZone === "mark" ? sourceSpellID : null
			};
			if (card.hasLocationCandidate(candidate)) return card.resolveLocationCandidate(candidate, "move:sourcePlayerCandidate");
			return false;
		}
		isCardInStoredSource(card, context) {
			const fromSeat = getMoveSeat(context.from);
			const fromSubZone = getMoveSubZone(context.from);
			const sourceSpellID = this.getSourceSpellID(context);
			if (getMoveZone(context.from) === "popup") return card.getPossibleLocations().some((candidate) => candidate.type === "popup" && candidate.spaceID === getPopupSpaceID(context.from));
			if (fromSeat === null || fromSeat === void 0 || Number.isNaN(fromSeat) || !fromSubZone) return false;
			return card.location === "player" && getCardPlayerLocationCandidates(card).some((candidate) => candidate.seatID === fromSeat && candidate.subZone === fromSubZone && (fromSubZone !== "mark" || sourceSpellID === null || sourceSpellID === void 0 || candidate.spellID === sourceSpellID));
		}
		isCardInPublicSource(card, context) {
			const fromZone = getMoveZone(context.from);
			return (fromZone !== null && isPublicZoneName(fromZone) ? this.room.zones.get(fromZone) : void 0)?.cards.includes(card) === true;
		}
		findUnknownStoredSourcePlaceholder(context, excludeCard = null) {
			const fromSeat = getMoveSeat(context.from);
			const fromSubZone = getMoveSubZone(context.from);
			if (getMoveZone(context.from) !== "popup" && (fromSeat === null || fromSeat === void 0 || Number.isNaN(fromSeat) || !fromSubZone)) return null;
			const excludedCards = [excludeCard, ...context.knownCards].filter((card) => Boolean(card));
			const sourceCards = getUnknownStoredSourceCards(this.room, context, excludedCards);
			if (fromSubZone === "mark" && excludeCard) {
				const placeholder = this.hiddenMarks.findHiddenMarkSourcePlaceholder(excludeCard, sourceCards);
				if (placeholder) return placeholder;
			}
			return sourceCards[0] ?? null;
		}
		findExactUnknownStoredSourcePlaceholder(context, excludeCard = null) {
			const fromSeat = getMoveSeat(context.from);
			const fromSubZone = getMoveSubZone(context.from);
			if (getMoveZone(context.from) !== "popup" && (fromSeat === null || fromSeat === void 0 || Number.isNaN(fromSeat) || !fromSubZone)) return null;
			const excludedCards = [excludeCard, ...context.knownCards].filter((card) => Boolean(card));
			return getUnknownStoredSourceCards(this.room, context, excludedCards).find((card) => getMoveZone(context.from) === "popup" ? !card.hasLocationCandidates() : isExactUnknownPlayerSourceCard(card, fromSeat)) ?? null;
		}
		getSourcePlaceholderReplacementCandidate(card, context) {
			const fromSeat = getMoveSeat(context.from);
			const fromSubZone = getMoveSubZone(context.from);
			const sourceSpellID = this.getSourceSpellID(context);
			return getCardPlayerLocationCandidates(card).find((candidate) => {
				return !(Number(candidate.seatID) === Number(fromSeat) && candidate.subZone === fromSubZone && (fromSubZone !== "mark" || candidate.spellID === sourceSpellID));
			}) ?? null;
		}
		createPlayerSourcePlaceholderForKnownCard(card, context) {
			const { sourceEvent } = context;
			const fromSeat = getMoveSeat(context.from);
			const fromSubZone = getMoveSubZone(context.from);
			if (fromSeat === null || fromSeat === void 0 || Number.isNaN(fromSeat)) return null;
			if (fromSubZone !== "hand") return null;
			if (card.id <= 0) return null;
			const placeholder = this.room.createExternalCards([], 1)[0];
			if (!placeholder) return null;
			placeholder.bindCandidates([fromSeat], "hand", null, { known: false });
			if (trackerLogger.enabled !== false) trackerLogger.info("玩家来源明牌缺少可置换实体，已创建瞬时匿名占位", {
				reason: "moveKnownCardsForContext:knownSourcePlaceholderFallback",
				knownCardID: card.id,
				placeholderCardID: placeholder.id,
				placeholderEntityID: placeholder.entityID,
				knownCardLocation: card.location,
				fromSeat,
				fromSubZone,
				sourceEvent
			});
			return placeholder;
		}
		alignVisibleSubZoneTransfer(card, context) {
			const fromSeat = getMoveSeat(context.from);
			const fromSubZone = getMoveSubZone(context.from);
			if (fromSeat === null || fromSeat === void 0 || Number.isNaN(fromSeat) || !fromSubZone) return false;
			const sourceSubZone = card.subZone;
			if (card.location !== "player" || card.isKnown !== true || card.seats.size !== 1 || sourceSubZone === null || sourceSubZone === "hand" || card.hasLocationCandidates()) return false;
			if (card.seats.has(fromSeat) && sourceSubZone === fromSubZone) return false;
			card.subZone = fromSubZone;
			card.spellID = fromSubZone === "mark" ? this.getSourceSpellID(context) : null;
			card.setSeats([fromSeat], "alignVisibleSubZoneTransfer");
			this.room.notifyCardChanged(card, {
				type: "card-bound",
				subZone: fromSubZone,
				spellID: card.spellID
			});
			if (trackerLogger.enabled !== false) trackerLogger.info("可见子区明牌已就地对齐到协议来源", {
				reason: "alignVisibleSubZoneTransfer",
				cardID: card.id,
				entityID: card.entityID,
				fromSubZone: sourceSubZone,
				toSeat: fromSeat,
				toSubZone: fromSubZone,
				spellID: card.spellID,
				sourceEvent: context.sourceEvent
			});
			return true;
		}
		swapKnownCardWithPlayerSourcePlaceholder(card, context, sourcePlaceholder) {
			const placeholder = sourcePlaceholder ?? this.findUnknownStoredSourcePlaceholder(context, card);
			if (!placeholder) return null;
			const fromSeat = getMoveSeat(context.from);
			const fromSubZone = getMoveSubZone(context.from);
			const sourceSpellID = this.getSourceSpellID(context);
			const replacementCandidate = this.getSourcePlaceholderReplacementCandidate(card, context);
			const oldLocation = card.location;
			const oldSubZone = card.subZone;
			const oldSeats = new Set(card.seats);
			const oldSpellID = card.spellID;
			const oldPopupSpaceID = card.popupSpaceID;
			const oldLocationCandidates = card.locationCandidates;
			const keepPlaceholderAtPreviousPublicPosition = this.hasPublicCandidateAt(card, oldLocation);
			const preserveAmbiguousIdentity = card.isKnown !== true && oldLocationCandidates.length > 1 && isExactUnknownPlayerSourceCard(placeholder, fromSeat);
			this.resolveStoredSourceCandidate(placeholder, context);
			this.room.removeCardsFromConstraintGroups([placeholder]);
			if (preserveAmbiguousIdentity) this.room.constraints.replaceCardInConstraintGroups(card, placeholder);
			if (getMoveZone(context.from) === "popup") {
				card.resolveLocationCandidate({
					type: "popup",
					spaceID: getPopupSpaceID(context.from)
				});
				card.confirmKnown();
			} else card.bindCandidates(fromSeat, fromSubZone, fromSubZone === "mark" ? sourceSpellID : null, { known: true });
			if (preserveAmbiguousIdentity) {
				placeholder.bindCandidates(oldSeats, oldSubZone, oldSpellID);
				placeholder.setLocationCandidates(oldLocationCandidates, "swapKnownCardWithPlayerSourcePlaceholder:preserveAmbiguousIdentity");
			} else if (replacementCandidate) {
				const oldPublicZone = this.room.zones.get(oldLocation);
				if (oldPublicZone) {
					if (trackerLogger.enabled !== false) trackerLogger.warn("来源占位置换跳过公共区回补，占位改为继承其它候选", {
						knownCardID: card.id,
						placeholderCardID: placeholder.id,
						oldLocation,
						oldPublicZoneCardCount: oldPublicZone.cards.length,
						oldPublicZoneHasKnownCard: oldPublicZone.cards.includes(card),
						fromSeat,
						fromSubZone,
						spellID: sourceSpellID,
						replacementCandidate,
						sourceEvent: context.sourceEvent
					});
				}
				placeholder.bindCandidates([replacementCandidate.seatID], replacementCandidate.subZone, replacementCandidate.spellID, { known: false });
			} else if (oldLocation === "popup") placeholder.resolveLocationCandidate({
				type: "popup",
				spaceID: oldPopupSpaceID
			});
			else if (oldLocation === "player") placeholder.bindCandidates(oldSeats, oldSubZone, oldSpellID);
			else restorePublicSourceSlot(this.room, card, placeholder, oldLocation, keepPlaceholderAtPreviousPublicPosition);
			this.hiddenMarks.removeHiddenMarkPlaceholder(placeholder);
			return placeholder;
		}
		hasPublicCandidateAt(card, zoneID) {
			if (!this.room.zones.has(zoneID)) return false;
			return card.locationCandidates.some((candidate) => candidate.type === "public" && candidate.zone === zoneID);
		}
		swapKnownCardWithPublicSourcePlaceholder(card, context) {
			const fromZone = getMoveZone(context.from);
			const fromPosition = getMovePosition(context.from);
			const sourceZone = fromZone !== null && isPublicZoneName(fromZone) ? this.room.zones.get(fromZone) : void 0;
			if (!sourceZone || sourceZone.cards.includes(card) || card.suspended === true) return null;
			const previousPublicZoneEntry = Array.from(this.room.zones.entries()).find(([, zone]) => {
				return zone.cards.includes(card);
			});
			if (!(card.location === "player" || card.location === "popup") && !previousPublicZoneEntry) return null;
			const replacement = this.takeCardsFromPublicZone(1, sourceZone.zoneID, fromPosition)[0];
			if (!replacement) return null;
			this.room.removeCardsFromConstraintGroups([replacement]);
			if (previousPublicZoneEntry) {
				const [previousZoneID, previousZone] = previousPublicZoneEntry;
				replacement.setLocationCandidates([], "swapKnownCardWithPublicSourcePlaceholder:publicCandidates");
				replacement.suspended = false;
				replacement.moveToPublicZone(previousZoneID);
				previousZone.replaceCard(card, replacement);
				if (trackerLogger.enabled !== false) trackerLogger.debug("公共区已知牌命中其它公共区实体，使用来源占位回填旧槽位", {
					cardID: card.id,
					replacementCardID: replacement.id,
					fromZone,
					fromPosition,
					previousZoneID
				});
				return replacement;
			}
			const oldSubZone = card.subZone;
			const oldSeats = new Set(Array.from(card.seats, Number));
			const oldSpellID = card.spellID;
			replacement.isKnown = false;
			replacement.bindCandidates(Array.from(oldSeats), oldSubZone, oldSpellID, { known: false });
			if (card.popupSpaceID !== null) replacement.resolveLocationCandidate({
				type: "popup",
				spaceID: card.popupSpaceID
			});
			this.hiddenMarks.replaceHiddenMarkPlaceholder(card, replacement);
			if (trackerLogger.enabled !== false) trackerLogger.debug("公共区已知牌命中本地玩家实体，使用公共来源实体替回", {
				cardID: card.id,
				replacementCardID: replacement.id,
				fromZone,
				fromPosition,
				oldSubZone,
				oldSeats: Array.from(oldSeats)
			});
			return replacement;
		}
		takeSourceCards(count, options) {
			const { from, to, sourceCards, sourceEvent } = options;
			const moveType = sourceEvent?.moveType ?? sourceEvent?.raw?.MoveType ?? options.moveType;
			const isPlayerTransfer = (moveType === MOVE_TYPE.MARK_GAIN || moveType === MOVE_TYPE.MOVE) && (to.type === "player" || to.type === "playerCandidates");
			const isDiscardGain = from.type === "public" && from.zone === "discard" && (moveType === MOVE_TYPE.GAIN || isPlayerTransfer);
			if (sourceCards?.length) {
				if (from.type === "player") {
					const explicitCards = [...new Set(sourceCards)].slice(0, count);
					removePopupSpaceCards(this.room, explicitCards);
					return explicitCards;
				}
				return this.takeSpecificSourceCards(sourceCards, count, {
					fromZone: from.type === "public" ? from.zone : null,
					fromPosition: getMovePosition(from),
					anonymousFallback: isDiscardGain
				});
			}
			if (from.type === "outside") {
				const externalCards = this.room.createExternalCards([], count);
				if (externalCards.length > 0) {
					if (trackerLogger.enabled !== false) trackerLogger.warn("游戏外来源创建匿名暗占位", {
						reason: "takeSourceCards:sourceOutside",
						requestedCount: count,
						placeholderCardIDs: externalCards.map((card) => card.id),
						from,
						to,
						sourceEvent
					});
				}
				return externalCards;
			}
			if (isDiscardGain) return this.room.createExternalCards([], count);
			if (from.type === "popup") return takePopupSpaceCards(this.room, count, from.spaceID);
			if (from.type === "player") {
				const markSpellID = getMoveMarkSpellID(from);
				const unknownCards = takeUnknownCardsFromPlayer(this.room, from.seatID, count, from.subZone, markSpellID);
				removePopupSpaceCards(this.room, unknownCards);
				if (unknownCards.length >= count || from.subZone === "hand") return unknownCards.slice(0, count);
				const selected = new Set(unknownCards);
				const knownCards = this.takeKnownCardsFromPlayerSubZone(from.seatID, count - unknownCards.length, from.subZone, markSpellID).filter((card) => !selected.has(card));
				return [...unknownCards, ...knownCards];
			}
			if (from.type === "unresolved") return this.takeCardsFromPublicZone(count, "pile", from.position);
			if (from.zone === "pile" && moveType === MOVE_TYPE.DRAW && options.knownCards?.length) {
				const known = new Set(options.knownCards);
				const remaining = this.room.getPublicEndpointCards("pile", count + known.size, from.position).filter((card) => !known.has(card)).slice(0, count);
				return this.takeSpecificSourceCards(remaining, remaining.length);
			}
			if (from.zone !== "pile" || moveType === MOVE_TYPE.DRAW) return this.takeCardsFromPublicZone(count, from.zone, from.position);
			const pile = this.room.getZone("pile");
			const selection = options.pileSelection;
			const position = selection === "bottomSearch" ? 0 : from.position;
			const topCount = typeof selection === "object" ? selection.topCount : void 0;
			const selected = pile.removeHidden(count, position, topCount);
			if (selection !== "bottomSearch" || selected.length === count) return selected;
			const remaining = pile.cards.filter((card) => !options.knownCards?.includes(card));
			this.room.removeCardsFromConstraintGroups(remaining);
			const released = remaining.flatMap((card) => {
				const id = this.room.anonymizeLocatedIdentity(card, "bottomSearch");
				return id === null ? [] : [id];
			});
			this.room.identity.anonymizeKnownPileIdentities(released, "bottomSearch");
			return [...selected, ...pile.removeHidden(count - selected.length, position)];
		}
		applyHandTotalDelta(sourceSeat, targetSeat, count) {
			if (!(count > 0) || sourceSeat === targetSeat) return;
			if (sourceSeat !== null && sourceSeat !== void 0) this.room.getPlayer(sourceSeat)?.applyObservedHandCountDelta(-count);
			if (targetSeat !== null && targetSeat !== void 0) this.room.getPlayer(targetSeat)?.applyObservedHandCountDelta(count);
		}
	};
	var RoomMovementKnownSources = class {
		room;
		sources;
		constructor(room, sources) {
			this.room = room;
			this.sources = sources;
		}
		resolve(context) {
			const { knownIDs } = context;
			const fromSeat = getMoveSeat(context.from);
			const fromZone = getMoveZone(context.from);
			const sourceIsOutside = context.from.type === "outside";
			const isExternalSource = sourceIsOutside || fromZone === "exile";
			if (sourceIsOutside) return this.resolveOutsideSource(context, isExternalSource);
			if (context.from.type === "public") return this.resolvePublicSource(context, context.from.zone, isExternalSource);
			if (context.from.type === "popup" || context.from.type === "player") return this.resolvePlayerSource(context, fromSeat, isExternalSource);
			context.knownCards = this.room.findCardsByIDs(knownIDs);
			return {
				missingIDs: knownIDs.filter((id) => !this.room.cardIndex.has(id)),
				createdCards: [],
				knownCardCreationReason: isExternalSource ? "external-source" : null,
				isExternalSource
			};
		}
		confirm(context, resolution) {
			const { knownIDs } = context;
			getMoveZone(context.from);
			getMoveSeat(context.from);
			context.from.type;
			const { missingIDs, createdCards, knownCardCreationReason, isExternalSource } = resolution;
			const createdCardSet = new Set(createdCards);
			const resumedCardIDs = [];
			const confirmedFromUnknownIDs = [];
			context.knownCards.forEach((card) => {
				if (this.room.detachedKnownCards.has(card)) {
					this.room.identity.registerCardEntity(card);
					if (trackerLogger.enabled !== false) trackerLogger.warn("已知移动缺少匿名来源槽，范围身份转为物理实体", { cardID: card.id });
				}
				const wasSuspended = card.suspended === true || this.room.suspendedKnownCards.has(card);
				this.room.identity.resumeSuspendedKnownCard(card);
				if (wasSuspended) resumedCardIDs.push(card.id);
				const isExpectedExternalCreation = knownCardCreationReason === "external-source" && createdCardSet.has(card);
				if (card.id > 0 && card.isKnown !== true && !isExpectedExternalCreation) confirmedFromUnknownIDs.push(card.id);
				if (card.id > 0) card.confirmKnown();
			});
			if (confirmedFromUnknownIDs.length > 0) {}
		}
		resolveOutsideSource(context, isExternalSource) {
			const { knownIDs } = context;
			let createdCards = [];
			const knownCardCreationReason = isExternalSource ? "external-source" : null;
			const existingCards = this.room.findCardsByIDs(knownIDs);
			const existingIDs = new Set(existingCards.map((card) => card.id));
			const missingIDs = knownIDs.filter((id) => !existingIDs.has(id));
			if (missingIDs.length > 0) createdCards = this.room.createExternalCards(missingIDs, missingIDs.length);
			const cardMap = new Map();
			existingCards.forEach((card) => cardMap.set(card.id, card));
			createdCards.forEach((card) => cardMap.set(card.id, card));
			context.knownCards = knownIDs.map((id) => cardMap.get(id)).filter((card) => card !== void 0);
			return {
				missingIDs,
				createdCards,
				knownCardCreationReason,
				isExternalSource
			};
		}
		resolvePublicSource(context, fromZone, isExternalSource) {
			const { knownIDs } = context;
			const fromPosition = getMovePosition(context.from);
			const sourceZone = this.room.zones.get(fromZone);
			const endpointCount = Math.max(knownIDs.length, Math.max(0, Math.floor(Number(context.cardCount) || 0)));
			let endpointCards = [];
			let availableTargets;
			return this.resolveKnownCardsFromCandidates(context, isExternalSource, (cardID) => {
				const existing = this.room.cardIndex.get(cardID);
				const existingInSource = Boolean(existing && sourceZone && sourceZone.cards.lastIndexOf(existing) >= 0);
				if (!existingInSource && !availableTargets) {
					endpointCards = this.getMaterializationEndpoints(fromZone, fromPosition, endpointCount, context.pileSelection === "bottomSearch");
					availableTargets = endpointCards.filter((card) => card.isAnonymous);
					availableTargets.length;
				}
				const target = existingInSource ? existing : availableTargets?.shift();
				return (isExternalSource && existingInSource ? existing : this.room.materialize(cardID, target ?? null)) ?? existing;
			}, (missingIDs) => {});
		}
		getMaterializationEndpoints(zone, position, count, fromBottom) {
			if (zone !== "pile" || normalizePublicPosition(position) !== "random") return this.room.getPublicEndpointCards(zone, count, position);
			const pile = this.room.getZone("pile").cards;
			const targets = [];
			for (let i = fromBottom ? 0 : pile.length - 1; i >= 0 && i < pile.length && targets.length < count; i += fromBottom ? 1 : -1) if (pile[i].isAnonymous) targets.push(pile[i]);
			return targets;
		}
		resolvePlayerSource(context, fromSeat, isExternalSource) {
			const { knownIDs, sourceCards } = context;
			const fromSubZone = getMoveSubZone(context.from);
			const markSpellID = getMoveMarkSpellID(context.from);
			const explicitTargets = sourceCards?.filter((card) => card.isAnonymous) ?? [];
			let sourceTargets = explicitTargets.length > 0 ? explicitTargets : getUnknownStoredSourceCards(this.room, context).filter((card) => card.isAnonymous).slice(0, knownIDs.length);
			if (getMoveZone(context.from) !== "popup" && fromSubZone === "hand") sourceTargets = sourceTargets.filter((card) => card.subZone === "hand");
			const availableTargets = [...sourceTargets];
			const sourceAnonymousCountBefore = availableTargets.length;
			if (fromSubZone === "mark" && getMoveSubZone(context.to) === "mark" && getMoveZone(context.to) === "player" && context.unknownCount === 0 && knownIDs.length === context.cardCount && knownIDs.length > 0 && availableTargets.length < knownIDs.length) {
				const usedTargets = new Set(availableTargets);
				getMoveTargetSeats(context.to).forEach((targetSeat) => {
					if (Number(targetSeat) === Number(fromSeat)) return;
					getUnknownPlayerSourceCards(this.room, targetSeat, fromSubZone, markSpellID).filter((card) => card.isAnonymous).forEach((card) => {
						if (usedTargets.has(card) || availableTargets.length >= knownIDs.length) return;
						usedTargets.add(card);
						availableTargets.push(card);
					});
				});
			}
			const collectDetails = trackerLogger.enabled !== false;
			const resolveAttempts = collectDetails ? [] : void 0;
			return this.resolveKnownCardsFromCandidates(context, isExternalSource, (cardID) => {
				const existing = this.room.cardIndex.get(cardID);
				const existingInSource = Boolean(existing && !this.room.detachedKnownCards.has(existing) && this.sources.isCardInStoredSource(existing, context));
				const target = existingInSource ? existing : availableTargets.shift();
				const ledgerBefore = collectDetails ? {
					inCardIndex: this.room.cardIndex.has(cardID),
					inUnlocated: this.room.unlocatedIdentities.has(cardID),
					inDeckIdentities: this.room.deckIdentities.has(cardID),
					existingLocation: existing?.location ?? null,
					existingSubZone: existing?.subZone ?? null,
					existingIsKnown: existing?.isKnown === true,
					existingInSource,
					tookAnonymousTarget: Boolean(target && target.isAnonymous),
					targetSubZone: target?.subZone ?? null,
					remainingAnonymousTargets: availableTargets.length
				} : void 0;
				const resolved = this.room.materialize(cardID, target ?? null) ?? existing;
				resolveAttempts?.push({
					cardID,
					...ledgerBefore,
					materializeOk: Boolean(resolved),
					afterInCardIndex: this.room.cardIndex.has(cardID)
				});
				return resolved;
			}, (missingIDs) => {
				if (trackerLogger.enabled !== false) trackerLogger.warn("玩家来源 known 路径实体缺口，将 createExternal", {
					knownIDs,
					missingIDs,
					fromSeat,
					fromSubZone,
					markSpellID,
					sourceAnonymousCountBefore,
					remainingAnonymousTargets: availableTargets.length,
					resolveAttempts,
					knownIDLedgers: knownIDs.map((cardID) => ({
						cardID,
						inCardIndex: this.room.cardIndex.has(cardID),
						inUnlocated: this.room.unlocatedIdentities.has(cardID),
						inDeckIdentities: this.room.deckIdentities.has(cardID)
					}))
				});
			});
		}
		resolveKnownCardsFromCandidates(context, isExternalSource, resolveCard, reportMissing) {
			const { knownIDs } = context;
			context.knownCards = knownIDs.map(resolveCard).filter((card) => Boolean(card));
			const missingIDs = knownIDs.filter((id) => !this.room.cardIndex.has(id));
			if (missingIDs.length === 0) return {
				missingIDs,
				createdCards: [],
				knownCardCreationReason: isExternalSource ? "external-source" : null,
				isExternalSource
			};
			reportMissing(missingIDs);
			const createdCards = this.room.createExternalCards(missingIDs, missingIDs.length);
			const cardMap = new Map(context.knownCards.map((card) => [card.id, card]));
			createdCards.forEach((card) => cardMap.set(card.id, card));
			context.knownCards = knownIDs.map((id) => cardMap.get(id)).filter((card) => Boolean(card));
			return {
				missingIDs: knownIDs.filter((id) => !cardMap.has(id)),
				createdCards,
				knownCardCreationReason: isExternalSource ? "external-source" : "known-fallback",
				isExternalSource
			};
		}
	};
	function isUnconstrainedPileToHand(context) {
		return context.from.type === "public" && context.from.zone === "pile" && context.to.type === "player" && context.to.subZone === "hand" && context.combinationID == null && context.expectedSlotsByLocation === void 0;
	}
	function createMoveContext(room, cardIDs, opt) {
		const { from, to: requestedTo, triggerSpellID, combinationID, cardCount = cardIDs.length, handMoveCount: requestedHandMoveCount, moveType = opt.sourceEvent?.moveType, expectedSlotsByLocation, anonymizeCards = [], requireAnonymizeSuccess = false, sourceCards, publicCandidateSource, forceRandomHandTransferCandidates = false, postMovePublicCandidates, sourceEvent } = opt;
		const to = requestedTo.type === "playerCandidates" ? playerMoveTarget(requestedTo.seatIDs, requestedTo) : requestedTo;
		const handMoveCount = Math.max(0, Number(requestedHandMoveCount ?? cardCount ?? cardIDs.length));
		const sourceHandSeat = getMoveSubZone(from) === "hand" ? getMoveSeat(from) : null;
		const targetHandSeat = getMoveSubZone(to) === "hand" ? getMoveSeat(to) : null;
		const isPileGain = from.type === "public" && from.zone === "pile" && targetHandSeat !== null && moveType === MOVE_TYPE.GAIN;
		const pileSelection = opt.pileSelection ?? (isPileGain ? room.getPileGainSelection(triggerSpellID ?? sourceEvent?.spellID ?? 0, targetHandSeat) ?? "bottomSearch" : void 0);
		const knownIDs = cardIDs.filter((id) => id > 0);
		const sourcePlayer = from.type === "player" ? room.getPlayer(from.seatID) : null;
		const context = {
			from,
			to,
			triggerSpellID,
			pileIdentityCardIDs: opt.pileIdentityCardIDs,
			pileIdentityEvent: opt.pileIdentityEvent,
			cardIDs,
			combinationID,
			cardCount: Number(cardCount),
			moveType,
			expectedSlotsByLocation,
			anonymizeCards: Array.from(new Set(anonymizeCards)).filter(Boolean),
			requireAnonymizeSuccess,
			sourceCards,
			pileSelection,
			consumeAnonymousTopRange: opt.consumeAnonymousTopRange,
			publicCandidateSource,
			forceRandomHandTransferCandidates,
			postMovePublicCandidates,
			sourceEvent,
			handMoveCount,
			sourceHandSeat,
			targetHandSeat,
			sourceHandTotalObserved: sourcePlayer?.hasObservedHandCount === true,
			sourceHandTotalBefore: sourcePlayer?.observedHandCount ?? 0,
			sourceHandUnknownCount: sourcePlayer?.unknownCardCount ?? 0,
			knownIDs,
			unknownCount: Math.max(0, Number(cardCount) || 0, cardIDs.length) - knownIDs.length,
			knownCards: [],
			movedUnknownCards: [],
			publicMovedCards: [],
			skipUnknownMovement: false
		};
		if (trackerLogger.enabled !== false) trackerLogger.debug("移动上下文创建", summarizeMoveContext(context, { includeSourceCardIDs: true }));
		return context;
	}
	var RoomMovementKnownPlacement = class {
		room;
		sources;
		hiddenMarks;
		constructor(room, sources, hiddenMarks) {
			this.room = room;
			this.sources = sources;
			this.hiddenMarks = hiddenMarks;
		}
		prepare(context) {
			const { knownCards } = context;
			const toZone = getMoveZone(context.to);
			if (knownCards.length === 0) {
				if (toZone === "player") this.hiddenMarks.resolver.resolveHiddenMarkCandidatesFromObservedMarkSnapshot(context);
				return null;
			}
			removePopupSpaceCards(this.room, knownCards);
			const swappedCardIDs = [];
			const resolvedSourceCardIDs = [];
			const playerSourceSwapAttempts = trackerLogger.enabled !== false ? [] : void 0;
			const observedEquipmentMarkSnapshot = getObservedEquipmentMarkSnapshot(context);
			return {
				swappedCardIDs,
				resolvedSourceCardIDs,
				playerSourceSwapAttempts,
				playerSourceContext: observedEquipmentMarkSnapshot ? {
					...context,
					from: {
						type: "player",
						seatID: observedEquipmentMarkSnapshot.observedSeat,
						subZone: "mark",
						markSpellID: observedEquipmentMarkSnapshot.markSpellID
					}
				} : context
			};
		}
		moveEachCard(context, placement) {
			const { knownCards } = context;
			const fromSubZone = getMoveSubZone(context.from);
			const spellID = getMoveCallbackSpellID(context, context.triggerSpellID);
			const subZone = getMoveSubZone(context.to);
			const targetSeats = getMoveTargetSeats(context.to);
			const toZone = getMoveZone(context.to);
			const { swappedCardIDs, resolvedSourceCardIDs, playerSourceContext } = placement;
			knownCards.forEach((card) => {
				const isFromPlayerSource = playerSourceContext.from.type === "popup" || playerSourceContext.from.type === "player";
				const shouldSwapSpeculativePlayerIdentity = isFromPlayerSource && card.isKnown !== true && card.locationCandidates.length > 1 && Boolean(this.sources.findExactUnknownStoredSourcePlaceholder(playerSourceContext, card));
				if (isFromPlayerSource && (!this.sources.isCardInStoredSource(card, playerSourceContext) || shouldSwapSpeculativePlayerIdentity)) this.swapPlayerSourceCard(card, context, placement);
				if (!isFromPlayerSource && context.from.type === "public" && !this.sources.isCardInPublicSource(card, context)) {
					const placeholder = this.sources.swapKnownCardWithPublicSourcePlaceholder(card, context);
					if (placeholder) {
						swappedCardIDs.push(card.id);
						this.registerPopupReplacement(placeholder);
					}
				}
				this.hiddenMarks.resolver.resolveHiddenMarkCandidateFromMove(card, context);
				if (this.sources.resolveStoredSourceCandidate(card, context)) resolvedSourceCardIDs.push(card.id);
				this.room.removeCardsFromConstraintGroups([card]);
				if (toZone === "player") {
					this.room.clearCardsFromPublicZones([card]);
					card.bindCandidates(targetSeats, subZone, subZone === "hand" && fromSubZone === "mark" ? null : spellID, { known: true });
				}
			});
		}
		swapPlayerSourceCard(card, context, placement) {
			const { sourceEvent } = context;
			const fromSeat = getMoveSeat(context.from);
			const fromSubZone = getMoveSubZone(context.from);
			const toZone = getMoveZone(context.to);
			const { swappedCardIDs, playerSourceSwapAttempts, playerSourceContext } = placement;
			if (this.sources.alignVisibleSubZoneTransfer(card, playerSourceContext)) return;
			const locationBeforeSwap = card.location;
			const placeholder = this.sources.swapKnownCardWithPlayerSourcePlaceholder(card, playerSourceContext);
			let fallbackPlaceholder = null;
			if (!placeholder && getMoveZone(context.from) !== "popup" && fromSubZone === "hand") {
				const createdSourcePlaceholder = !(context.sourceHandTotalObserved && context.sourceHandTotalBefore <= context.handMoveCount && toZone !== "player") ? this.sources.createPlayerSourcePlaceholderForKnownCard(card, playerSourceContext) : null;
				if (createdSourcePlaceholder) fallbackPlaceholder = this.sources.swapKnownCardWithPlayerSourcePlaceholder(card, playerSourceContext, createdSourcePlaceholder);
				if (!fallbackPlaceholder && createdSourcePlaceholder) {
					if (trackerLogger.enabled !== false) trackerLogger.warn("已创建来源瞬时匿名占位但仍未完成置换", {
						knownCardID: card.id,
						placeholderCardID: createdSourcePlaceholder.id,
						placeholderEntityID: createdSourcePlaceholder.entityID,
						fromSeat,
						fromSubZone,
						toZone,
						sourceEvent
					});
				}
				if (!fallbackPlaceholder) {
					if (trackerLogger.enabled !== false) trackerLogger.warn("玩家来源明牌未找到可立即置换的手牌占位", {
						knownCardID: card.id,
						fromSeat,
						fromSubZone,
						toZone,
						sourceHandCards: (fromSeat === null ? [] : getPlayerHandCardsBySeat(this.room, fromSeat)).map((sourceCard) => ({
							cardID: sourceCard.id,
							isKnown: sourceCard.isKnown,
							suspended: sourceCard.suspended,
							seats: Array.from(sourceCard.seats, Number),
							hasLocationCandidates: sourceCard.hasLocationCandidates(),
							hasPlayerLocationCandidates: sourceCard.locationCandidates.some((candidate) => candidate.type === "player")
						})),
						sourceEvent
					});
				}
			}
			this.registerPopupReplacement(placeholder);
			this.registerPopupReplacement(fallbackPlaceholder);
			playerSourceSwapAttempts?.push({
				knownCardID: card.id,
				locationBeforeSwap,
				locationAfterSwap: card.location,
				primaryPlaceholderID: placeholder?.id ?? null,
				fallbackPlaceholderID: fallbackPlaceholder?.id ?? null,
				stillInPublicZones: Array.from(this.room.zones.entries()).filter(([, zone]) => zone.cards.includes(card)).map(([zoneID, zone]) => ({
					zoneID,
					index: zone.cards.indexOf(card),
					zoneCardCount: zone.cards.length
				}))
			});
			swappedCardIDs.push(card.id);
		}
		registerPopupReplacement(placeholder) {
			if (placeholder?.popupSpaceID !== null && placeholder?.popupSpaceID !== void 0) registerPopupSpaceCards(this.room, placeholder.popupSpaceID, [placeholder]);
		}
		finishMove(context, placement) {
			const { combinationID, expectedSlotsByLocation, knownCards, sourceEvent } = context;
			const position = getMovePosition(context.to);
			getMoveCallbackSpellID(context, context.triggerSpellID);
			getMoveSubZone(context.to);
			const targetSeats = getMoveTargetSeats(context.to);
			const toZone = getMoveZone(context.to);
			const { swappedCardIDs, resolvedSourceCardIDs } = placement;
			if (toZone === "popup") {
				knownCards.forEach((card) => card.resolveLocationCandidate({
					type: "popup",
					spaceID: getPopupSpaceID(context.to)
				}));
				registerPopupSpaceCards(this.room, getPopupSpaceID(context.to), knownCards);
				return;
			}
			if (toZone === "player") {
				this.hiddenMarks.resolver.resolveHiddenMarkCandidatesFromObservedMarkSnapshot(context);
				if (!isUnconstrainedPileToHand(context)) this.room.createConstraintGroup({
					id: combinationID ?? void 0,
					cards: knownCards,
					candidateSeats: targetSeats,
					expectedSlotsByLocation,
					known: true,
					sourceEvent: sourceEvent ?? { type: "moveCards" }
				});
				return;
			}
			this.repairPublicResidues(context, placement);
			const targetZone = this.room.zones.get(toZone);
			if (targetZone) targetZone.add(knownCards, position);
			else knownCards.forEach((card) => card.moveToPublicZone(toZone));
			context.publicMovedCards.push(...knownCards);
		}
		collectPublicResidues(knownCards) {
			const collectDetails = trackerLogger.enabled !== false;
			return knownCards.flatMap((card) => {
				const residues = [];
				this.room.zones.forEach((zone, zoneID) => {
					const index = zone.cards.indexOf(card);
					if (index === -1) return;
					residues.push({
						card,
						zoneID,
						details: collectDetails ? {
							cardID: card.id,
							index,
							zoneCardCount: zone.cards.length,
							cardLocation: card.location,
							cardSubZone: card.subZone,
							cardSeats: Array.from(card.seats, Number),
							hasLocationCandidates: card.hasLocationCandidates(),
							hasPlayerLocationCandidates: card.locationCandidates.some((candidate) => candidate.type === "player")
						} : void 0
					});
				});
				return residues;
			});
		}
		repairPublicResidues(context, placement) {
			const { knownCards, sourceEvent } = context;
			const fromSeat = getMoveSeat(context.from);
			const fromSubZone = getMoveSubZone(context.from);
			const position = getMovePosition(context.to);
			const toZone = getMoveZone(context.to);
			if (fromSeat === null || fromSeat === void 0 || Number.isNaN(fromSeat)) return;
			const { playerSourceSwapAttempts } = placement;
			const knownCardSet = new Set(knownCards);
			const sourceHandCards = fromSubZone === "hand" ? getPlayerHandCardsBySeat(this.room, fromSeat).filter((sourceCard) => !knownCardSet.has(sourceCard) && !sourceCard.suspended) : [];
			const usedPublicResiduePlaceholders = new Set();
			const canUseKnownSourcePlaceholder = context.sourceHandTotalObserved && fromSubZone === "hand" && context.sourceHandTotalBefore <= context.handMoveCount;
			const publicResidues = this.collectPublicResidues(knownCards);
			if (publicResidues.length > 0) {
				const collectDetails = trackerLogger.enabled !== false;
				const repairedResidues = collectDetails ? [] : void 0;
				const unrepairedResidues = collectDetails ? [] : void 0;
				publicResidues.forEach(({ card, zoneID, details }) => {
					const zone = this.room.zones.get(zoneID);
					if (fromSubZone !== "hand" || !zone?.cards.includes(card)) {
						unrepairedResidues?.push({
							zoneID,
							...details
						});
						return;
					}
					let placeholder = sourceHandCards.find((sourceCard) => {
						if (sourceCard === card || usedPublicResiduePlaceholders.has(sourceCard)) return false;
						if (sourceCard.isKnown !== true) return true;
						return canUseKnownSourcePlaceholder;
					}) ?? null;
					const createdFallback = !placeholder;
					if (!placeholder) {
						placeholder = this.room.createExternalCards([], 1)[0] ?? null;
						if (placeholder) {
							if (trackerLogger.enabled !== false) trackerLogger.warn("公共区残留修复创建匿名回补占位", {
								reason: "moveKnownCardsForContext:publicResidueFallback",
								knownCardID: card.id,
								placeholderCardID: placeholder.id,
								residue: {
									zoneID,
									...details
								},
								fromSeat,
								fromSubZone,
								toZone,
								position,
								sourceHandTotalObserved: context.sourceHandTotalObserved,
								sourceHandTotalBefore: context.sourceHandTotalBefore,
								handMoveCount: context.handMoveCount,
								canUseKnownSourcePlaceholder,
								sourceEvent
							});
						}
					}
					if (!placeholder) {
						unrepairedResidues?.push({
							zoneID,
							...details
						});
						return;
					}
					usedPublicResiduePlaceholders.add(placeholder);
					this.room.removeCardsFromConstraintGroups([placeholder]);
					const placeholderWasKnown = placeholder.isKnown === true;
					const keepPreviousPosition = this.sources.hasPublicCandidateAt(card, zoneID);
					restorePublicSourceSlot(this.room, card, placeholder, zoneID, keepPreviousPosition);
					this.hiddenMarks.placeholders.removeHiddenMarkPlaceholder(placeholder);
					repairedResidues?.push({
						zoneID,
						...details,
						placeholderCardID: placeholder.id,
						placeholderWasKnown,
						createdFallback,
						zoneCardCountAfter: zone.cards.length
					});
				});
				if (trackerLogger.enabled !== false) trackerLogger.warn("玩家来源明牌残留公共区，已尝试用来源占位回补旧公共区槽位", {
					fromSeat,
					fromSubZone,
					toZone,
					position,
					cardIDs: knownCards.map((card) => card.id),
					repairedResidues,
					unrepairedResidues,
					playerSourceSwapAttempts,
					sourceEvent
				});
			}
		}
	};
	var RoomMovementUnknownPlacement = class {
		room;
		sources;
		candidates;
		constructor(room, sources, candidates) {
			this.room = room;
			this.sources = sources;
			this.candidates = candidates;
		}
		move(context) {
			const { combinationID, expectedSlotsByLocation, sourceEvent, unknownCount } = context;
			const fromSeat = getMoveSeat(context.from);
			const fromSubZone = getMoveSubZone(context.from);
			const fromPosition = getMovePosition(context.from);
			const fromZone = getMoveZone(context.from);
			const position = getMovePosition(context.to);
			const spellID = getMoveCallbackSpellID(context, context.triggerSpellID);
			const subZone = getMoveSubZone(context.to);
			const targetSeats = getMoveTargetSeats(context.to);
			const toZone = getMoveZone(context.to);
			if (unknownCount <= 0) return;
			if (context.skipUnknownMovement) return;
			if (toZone === "player") {
				const movedUnknownCards = this.sources.takeSourceCards(unknownCount, context);
				if (this.room.trackingMode === "degraded" && movedUnknownCards.length < unknownCount) movedUnknownCards.push(...this.room.createExternalCards([], unknownCount - movedUnknownCards.length));
				context.movedUnknownCards = movedUnknownCards;
				movedUnknownCards.forEach((card) => {
					this.sources.resolveStoredSourceCandidate(card, context);
				});
				this.room.removeCardsFromConstraintGroups(movedUnknownCards);
				movedUnknownCards.forEach((card) => {
					card.bindCandidates(targetSeats, subZone, subZone === "hand" && fromSubZone === "mark" ? null : spellID, { known: card.isKnown });
				});
				const constraintCreated = movedUnknownCards.length > 0 && targetSeats.length > 0 && !isUnconstrainedPileToHand(context);
				if (constraintCreated) this.room.createConstraintGroup({
					id: combinationID ?? void 0,
					cards: movedUnknownCards,
					candidateSeats: targetSeats,
					expectedSlotsByLocation,
					known: false,
					sourceEvent: sourceEvent ?? { type: "moveCards:unknown" }
				});
				if (trackerLogger.enabled !== false) trackerLogger.debug("未知牌进入玩家区", {
					requestedCount: unknownCount,
					movedCardIDs: movedUnknownCards.map((card) => card.id),
					fromSeat,
					fromSubZone,
					fromZone,
					targetSeats,
					subZone,
					spellID,
					knownSourceCardIDs: movedUnknownCards.filter((card) => card.isKnown === true).map((card) => card.id),
					constraintCreated
				});
				return;
			}
			this.anonymizeDiscardReturnSource(context);
			const movedUnknownCards = this.sources.takeSourceCards(unknownCount, context);
			const takenCount = movedUnknownCards.length;
			if (takenCount < unknownCount) {
				const fallbackCount = unknownCount - takenCount;
				const fallbackCards = this.room.createExternalCards([], fallbackCount);
				if (fallbackCards.length > 0 && this.room.trackingMode === "full") {
					if (trackerLogger.enabled !== false) trackerLogger.warn("来源实体不足，创建匿名暗占位补足公共区移动", {
						reason: "moveUnknownCardsForContext:publicFallback",
						requestedCount: unknownCount,
						takenCount,
						createdPlaceholderCount: fallbackCards.length,
						placeholderCardIDs: fallbackCards.map((card) => card.id),
						fromSeat,
						fromSubZone,
						fromZone,
						fromPosition,
						toZone,
						position,
						spellID,
						sourceEvent
					});
				}
				movedUnknownCards.push(...fallbackCards);
			}
			context.movedUnknownCards = movedUnknownCards;
			movedUnknownCards.forEach((card) => {
				this.sources.resolveStoredSourceCandidate(card, context);
			});
			this.room.removeCardsFromConstraintGroups(movedUnknownCards);
			if (toZone === "popup") {
				movedUnknownCards.forEach((card) => card.resolveLocationCandidate({
					type: "popup",
					spaceID: getPopupSpaceID(context.to)
				}));
				registerPopupSpaceCards(this.room, getPopupSpaceID(context.to), movedUnknownCards);
				return;
			}
			const targetZone = this.room.zones.get(toZone);
			if (targetZone) targetZone.add(movedUnknownCards, position);
			else movedUnknownCards.forEach((card) => card.moveToPublicZone(toZone));
			context.publicMovedCards.push(...movedUnknownCards);
			this.candidates.updatePublicCandidatesAfterUnknownPileReturn({
				toZone,
				position,
				count: unknownCount
			});
		}
		anonymizeDiscardReturnSource(context) {
			if (getMoveZone(context.from) !== "discard" || getMoveZone(context.to) !== "pile" || context.moveType !== MOVE_TYPE.POPUP_RETURN || context.knownIDs.length > 0 || context.sourceCards?.length) return;
			const sourceCards = this.room.getPublicZone("discard").cards.filter((card) => card.id > 0);
			this.room.identity.registerAmbiguousOutsideGroup(sourceCards.map((card) => card.id));
			sourceCards.forEach((card) => this.room.anonymizeLocatedIdentity(card, "moveCards:anonymousDiscardReturn", { preservePlacement: true }));
		}
	};
	var RoomMovement = class {
		room;
		sources;
		candidates;
		hiddenMarks;
		knownSources;
		knownPlacement;
		unknownPlacement;
		constructor(room) {
			this.room = room;
			this.hiddenMarks = new RoomMovementHiddenMarks(room);
			this.sources = new RoomMovementSources(room, this.hiddenMarks.placeholders);
			this.candidates = new RoomMovementCandidates(room);
			this.knownSources = new RoomMovementKnownSources(room, this.sources);
			this.knownPlacement = new RoomMovementKnownPlacement(room, this.sources, this.hiddenMarks);
			this.unknownPlacement = new RoomMovementUnknownPlacement(room, this.sources, this.candidates);
		}
		createMoveContext(cardIDs, request) {
			return createMoveContext(this.room, cardIDs, request);
		}
		resolveKnownMoveCards(context) {
			if (!context.knownIDs.length) return;
			const resolution = this.knownSources.resolve(context);
			this.knownSources.confirm(context, resolution);
		}
		applyMoveCandidatePropagation(context) {
			const { handMoveCount, sourceEvent, sourceHandSeat, targetHandSeat, unknownCount, forceRandomHandTransferCandidates } = context;
			const fromZone = getMoveZone(context.from);
			const fromPosition = getMovePosition(context.from);
			const position = getMovePosition(context.to);
			const subZone = getMoveSubZone(context.to);
			const toZone = getMoveZone(context.to);
			if (this.hiddenMarks.equipment.handleMuniuMarkMove(context)) return;
			if (this.hiddenMarks.handleHiddenMarkMove(context)) return;
			if (this.candidates.markStoredToHandCandidates({
				fromPopupSpaceID: context.knownIDs.length === 0 ? getPopupSpaceID(context.from) : void 0,
				fromSeat: getMoveSubZone(context.from) === "mark" && context.knownIDs.length === 0 ? getMoveSeat(context.from) : null,
				fromSpellID: getMoveMarkSpellID(context.from),
				toSeat: context.targetHandSeat,
				count: context.unknownCount,
				sourceEvent: context.sourceEvent
			})) context.skipUnknownMovement = true;
			if (forceRandomHandTransferCandidates || this.candidates.shouldPropagateRandomHandTransferCandidates({
				sourceSeat: sourceHandSeat,
				targetSeat: targetHandSeat,
				count: handMoveCount,
				unknownCount,
				sourceHandTotalObserved: context.sourceHandTotalObserved,
				sourceHandTotalBefore: context.sourceHandTotalBefore,
				sourceHandUnknownCount: context.sourceHandUnknownCount,
				sourceEvent
			})) {
				const propagatedCards = this.candidates.markRandomHandTransferCandidates({
					fromSeat: sourceHandSeat,
					targetSeat: targetHandSeat,
					count: handMoveCount,
					sourceTotalBefore: context.sourceHandTotalObserved ? context.sourceHandTotalBefore : void 0,
					sourceHandTotalObserved: context.sourceHandTotalObserved,
					sourceUnknownCount: context.sourceHandTotalObserved ? context.sourceHandUnknownCount : void 0,
					sourceEvent,
					force: forceRandomHandTransferCandidates
				});
				context.skipUnknownMovement = context.skipUnknownMovement || propagatedCards.length > 0;
			}
			if (this.candidates.shouldMarkRandomHandToPublicCandidates(sourceHandSeat, targetHandSeat, toZone, unknownCount)) this.candidates.markRandomHandToPublicCandidates({
				fromSeat: sourceHandSeat,
				toZone,
				position,
				unknownCount,
				candidateSource: context.publicCandidateSource
			});
			if (!context.pileSelection || context.sourceCards?.length) this.candidates.propagatePublicCandidatesToHand({
				fromZone,
				fromPosition,
				toZone,
				targetSeat: targetHandSeat,
				subZone,
				count: handMoveCount,
				sourceEvent
			});
		}
		moveUnknownCardsForContext(context) {
			const pile = context.pileSelection && context.from.type === "public" && context.from.zone === "pile" ? this.room.getZone("pile") : void 0;
			const pileTop = context.pileSelection === "bottomSearch" ? pile?.cards[pile.cards.length - 1] : void 0;
			this.unknownPlacement.move(context);
			const emptiedPile = pile?.cards.length === 0 && context.movedUnknownCards.length > 0;
			if (!emptiedPile && (!pileTop || !context.movedUnknownCards.includes(pileTop)) || context.to.type !== "player" || context.to.subZone !== "hand") return;
			for (const { card } of this.room.ambiguousKnownIndex.items.values()) {
				if (card.location !== "player" || !card.publicCandidates.some((candidate) => candidate.zone === "pile" && (emptiedPile || candidate.position === "top"))) continue;
				card.setLocationCandidates([...card.locationCandidates.filter((candidate) => candidate.type !== "public" || candidate.zone !== "pile" || !emptiedPile && candidate.position !== "top"), {
					type: "player",
					seatID: context.to.seatID,
					subZone: "hand",
					spellID: null
				}], "pileSelection:publicConsumed");
			}
		}
		moveKnownCardsForContext(context) {
			const placement = this.knownPlacement.prepare(context);
			if (!placement) return;
			this.knownPlacement.moveEachCard(context, placement);
			this.knownPlacement.finishMove(context, placement);
		}
		createPublicMoveConstraintGroup(context) {
			const { combinationID, publicMovedCards, sourceEvent } = context;
			if (getMoveZone(context.to) === "player" || !combinationID || publicMovedCards.length === 0) return;
			this.room.createConstraintGroup({
				id: combinationID,
				cards: publicMovedCards,
				sourceEvent: sourceEvent ?? { type: "moveCards:publicGroup" }
			});
		}
	};
	var Room = class extends RoomBase {
		trackingModeValue = "full";
		get trackingMode() {
			return this.trackingModeValue;
		}
		get isPileCountKnown() {
			return this.isDeckReady && (this.trackingMode === "full" || this.hasProtocolPileCount);
		}
		cards = [];
		exchangeZone = new ExchangeZone(this);
		get detachedKnownCards() {
			return this.identity.detachedKnownCards;
		}
		get trackedCards() {
			return this.identity.trackedCards;
		}
		get cardIndex() {
			return this.identity.cardIndex;
		}
		get unlocatedIdentities() {
			return this.identity.unlocatedIdentities;
		}
		get deckIdentities() {
			return this.identity.deckIdentities;
		}
		constraintGroups = new Map();
		get suspendedKnownCards() {
			return this.identity.suspendedKnownCards;
		}
		publicViewRevision = 0;
		dirtyCardLog = new DirtyCardLog();
		mainHand = new MainHandProjection(this);
		get dirtyCardEvents() {
			return this.dirtyCardLog.events;
		}
		get dirtyCardSeq() {
			return this.dirtyCardLog.seq;
		}
		dirtyPublicZones = new Set();
		get pileIdentityLedger() {
			return this.identity.ledgerView;
		}
		playerSnapshot = new PlayerSnapshot(this);
		identity = new RoomIdentity(this);
		pileOrder = new RoomPileOrder(this);
		shuffle = new RoomShuffle(this, (known) => {
			this.hasProtocolPileCount = known;
		});
		moveEvents = new RoomMoveEvents(this);
		reconnection = new RoomReconnect(this);
		get moveEventHandlers() {
			return this.moveEvents.moveEventHandlers;
		}
		constructor({ gameState = new GameState() } = {}) {
			super(gameState);
			this.zones = new Map([
				["outside", new Zone("outside", this)],
				["pile", new Zone("pile", this)],
				["discard", new Zone("discard", this)],
				["exile", new Zone("exile", this)],
				["process", new Zone("process", this)],
				["exchange", this.exchangeZone]
			]);
			this.ambiguousKnownIndex = new AmbiguousKnownIndex(this);
			this.locationIndex = new CardLocationIndex();
			this.resetMutableRoomState();
			this.publicZones = new RoomPublicZones(this);
			this.constraints = new RoomConstraints(this);
			this.movement = new RoomMovement(this);
			this.game.bindRoom(this);
		}
		resetMutableRoomState() {
			this.pileOrder.clear();
			this.mainHand.reset();
			this.publicViewRevision = 0;
			this.isDeckReady = false;
			this.hasProtocolPileCount = false;
			this.cards.length = 0;
			this.anonymousEntitySeq = -1;
			this.identity.reset();
			this.constraintGroups.clear();
			this.constraintGroupSeq = 0;
			this.constraintGroupsDirty = false;
			this.lastResolveRounds = 0;
			this.maxResolveRounds = 0;
			this.dirtyCardLog.reset();
			this.dirtyPublicZones.clear();
			this.viewDirty = false;
			this.playerSnapshot.reset();
			this.locationIndex.rebuild(this, { record: false });
			this.ambiguousKnownIndex.rebuild([], { record: false });
		}
		degradeTracking(snapshot) {
			if (this.trackingMode === "degraded") {
				if (snapshot) {
					this.pileOrder.clear();
					this.reconnection.restore(snapshot);
				}
				return;
			}
			this.pileOrder.clear();
			this.trackingModeValue = "degraded";
			this.players.forEach((player) => player.invalidateObservedHandCount());
			this.identity.reconcilePileCount(this.getZone("pile").cards.length);
			if (snapshot) this.reconnection.restore(snapshot);
			if (!snapshot && this.isDeckReady) this.resolveConstraints();
			this.markViewDirty("tracking-mode:degraded");
		}
		restoreReconnectHand(snapshot) {
			this.pileOrder.clear();
			this.reconnection.restoreHand(snapshot);
		}
		restorePileCount(cardCount) {
			this.pileOrder.clear();
			this.publicZones.restorePileCount(cardCount);
			this.hasProtocolPileCount = true;
		}
		initDeck(cardIDs) {
			this.zones.forEach((zone) => zone.clear());
			this.resetMutableRoomState();
			const pile = this.getZone("pile");
			const deckCards = [];
			for (let i = 0; i < cardIDs.length; i += 1) {
				const card = new Card(0, this);
				this.identity.registerCardEntity(card);
				deckCards.push(card);
			}
			pile.replaceAll(deckCards);
			this.identity.initialize(cardIDs);
			this.locationIndex.rebuild(this);
			this.ambiguousKnownIndex.rebuild(Array.from(this.constraintGroups.values()));
			syncPlayerViewGroups(this);
			this.rebuildPlayerSnapshot();
			this.constraintGroupsDirty = false;
			this.dirtyPublicZones.clear();
			this.counter = new CardCounter(this);
			this.isDeckReady = true;
			this.mainHand.refresh();
			this.moveEvents.onDeckInitialized();
			this.reconnection.onDeckInitialized();
		}
		applyPileIdentityReveal(cardIDs, location) {
			return this.identity.applyPileIdentityReveal(cardIDs, location);
		}
		registerPlayers(infos, currentUserID) {
			this.seatIDs = [];
			this.players.clear();
			this.mySeatID = void 0;
			infos.forEach((info) => {
				const seatNum = info.seat_id ?? info.SeatID ?? 0;
				if (!this.seatIDs.includes(seatNum)) this.seatIDs.push(seatNum);
				const player = new Player(seatNum, this);
				this.players.set(seatNum, player);
				const uuid = info.user_temp_id ?? info.ClientID ?? void 0;
				if (currentUserID !== void 0 && uuid === currentUserID) this.setMySeatID(seatNum);
			});
			this.seatIDs.sort((a, b) => a - b);
			this.size = this.seatIDs.length;
			this.game.syncRoomSeats(this);
			this.game.isRecord = this.mySeatID === void 0;
			if (this.isDeckReady) {
				this.locationIndex.rebuild(this);
				syncPlayerViewGroups(this);
			}
			this.mainHand.refresh();
		}
		setPlayerShowStatuses(statuses) {
			let changed = false;
			for (const [seatID, status] of statuses) {
				const player = this.getPlayer(seatID);
				if (!player || player.isShown === (status === 1)) continue;
				player.isShown = status === 1;
				changed = true;
			}
			if (changed) {
				this.updateFixedViewIds();
				this.markViewDirty("player-show-status");
			}
			return changed;
		}
		registerMoveEventHandler(spellID, handler) {
			this.moveEvents.registerMoveEventHandler(spellID, handler);
		}
		registerSkillPlugin(plugin) {
			this.moveEvents.registerSkillPlugin(plugin);
		}
		getSkillMoveRules(spellID) {
			return this.moveEvents.getSkillMoveRules(spellID);
		}
		getPileGainSelection(spellID, seatID) {
			return this.moveEvents.getPileGainSelection(spellID, seatID);
		}
		beforeNormalizeMove(patched, raw) {
			return this.moveEvents.beforeNormalizeMove(patched, raw);
		}
		afterMoveCommitted(event) {
			return this.moveEvents.afterMoveCommitted(event);
		}
		notifyCardsRevealed(cardIDs) {
			this.moveEvents.notifyCardsRevealed(cardIDs);
		}
		dispatchSkillProtocolEvent(event) {
			return this.moveEvents.dispatchSkillProtocolEvent(event);
		}
		decorateMoveEvent(event) {
			return this.moveEvents.decorateMoveEvent(event);
		}
		mergeCandidateSeats(currentSeats, nextSeats = []) {
			const nextSeatSet = toSeatSet(nextSeats);
			if (nextSeatSet.size === 0) return toSeatSet(currentSeats);
			if (!currentSeats || currentSeats.size === 0) return nextSeatSet;
			const intersection = Array.from(currentSeats).filter((seat) => nextSeatSet.has(seat));
			return intersection.length > 0 ? new Set(intersection) : nextSeatSet;
		}
		findCardsByIDs(cardIDs = []) {
			return cardIDs.filter((id) => id > 0).map((id) => this.cardIndex.get(id)).filter((card) => card !== void 0);
		}
		getPublicEndpointCards(zoneID, count, position) {
			const cards = this.zones.get(zoneID)?.cards ?? [];
			if (!(count > 0)) return [];
			if (normalizePublicPosition(position) === "bottom") return cards.slice(0, count);
			return cards.slice(-count).reverse();
		}
		anonymizeLocatedIdentity(card, reason = "anonymizeLocatedIdentity", options = {}) {
			return this.identity.anonymizeLocatedIdentity(card, reason, options);
		}
		probeMaterialize(cardID, target = null) {
			return this.identity.probeMaterialize(cardID, target);
		}
		materialize(cardID, target = null) {
			return this.identity.materialize(cardID, target);
		}
		materializeAtPublicEndpoint(cardIDs, zoneID, position) {
			return this.identity.materializeAtPublicEndpoint(cardIDs, zoneID, position);
		}
		getCardOrder(card) {
			return this.identity.getCardOrder(card);
		}
		hasCardEntity(card) {
			return this.identity.hasCardEntity(card);
		}
		allocateAnonymousEntityID() {
			return this.anonymousEntitySeq--;
		}
		createExternalCards(cardIDs = [], count = cardIDs.length) {
			return this.identity.createExternalCards(cardIDs, count);
		}
		clearCardsFromPublicZones(cards = []) {
			return this.publicZones.clearCardsFromPublicZones(cards);
		}
		getZone(zoneID) {
			return this.zones.get(zoneID);
		}
		getPublicZone(zoneID) {
			return zoneID && this.zones.has(zoneID) ? this.getZone(zoneID) : this.getZone("pile");
		}
		resolveEquipmentContainerLocationCandidates(candidate) {
			return this.movement.hiddenMarks.equipment.resolveEquipmentContainerLocationCandidates(candidate);
		}
		getPlayerHandCardIDs(seatID, options = {}) {
			return this.publicZones.getPlayerHandCardIDs(seatID, options);
		}
		shouldRevealPlayerHandAsFullHand(seatID, handCount) {
			const player = this.getPlayer(seatID);
			if (player?.hasObservedHandCount) return shouldRevealAsFullHand({
				handCount,
				observedHandCount: player.observedHandCount
			});
			if (this.trackingMode === "degraded") return false;
			const localHandCount = this.refreshPlayerSnapshot().filter((card) => card.subZone === "hand" && card.seats.has(seatID)).length;
			return shouldRevealAsFullHand({
				handCount,
				localHandCount
			});
		}
		removeCardsFromConstraintGroups(cards = []) {
			return this.constraints.removeCardsFromConstraintGroups(cards);
		}
		notifyCardChanged(card, event = {}) {
			if (!card) return;
			this.constraints?.recordTouchedSeats(card, event);
			this.dirtyCardLog.append(card, event);
		}
		notifyCardStatusChanged(card) {
			this.dirtyCardLog.append(card, { type: "card-status-changed" }, true);
		}
		revealPublicCandidates(cardIDs, candidate) {
			return this.identity.revealPublicCandidates(cardIDs, candidate);
		}
		markViewDirty(_reason = "view-dirty") {
			this.viewDirty = true;
		}
		clearViewDirty() {
			this.viewDirty = false;
		}
		notifyPublicProjectionChanged() {
			this.publicViewRevision += 1;
		}
		markPublicZoneDirty(zoneID) {
			if (zoneID === null || zoneID === void 0) return;
			this.dirtyPublicZones.add(zoneID);
			this.publicViewRevision += 1;
		}
		markConstraintGroupsDirty(_reason = "constraint-groups-dirty") {
			this.constraintGroupsDirty = true;
		}
		shufflePile(options = {}) {
			this.shuffle.shufflePile(options);
		}
		createConstraintGroup(options = {}) {
			return this.constraints.createConstraintGroup(options);
		}
		resolveConstraints() {
			this.constraints.resolveConstraints(void 0);
			reconcilePopupSpaces(this);
		}
		rebuildPlayerSnapshot() {
			return this.playerSnapshot.rebuild();
		}
		refreshPlayerSnapshot() {
			return this.playerSnapshot.refresh();
		}
		syncObservedPlayerHandCount(seatID, count, options = {}) {
			const player = this.getPlayer(seatID);
			if (!player) return;
			player.syncObservedHandCount(count, { deferRefresh: true });
			if (options.resolve !== false) this.resolveConstraints();
		}
		moveCards(cardIDs, request) {
			const context = this.movement.createMoveContext(cardIDs, request);
			const pileSnapshot = this.identity.capturePileMoveSnapshot(context);
			const anonymization = this.identity.anonymizeMoveSourceCards(context.anonymizeCards, context.requireAnonymizeSuccess);
			if (!anonymization.success) return false;
			if (anonymization.pileIdentityIDs.length > 0) this.identity.anonymizeKnownPileIdentities(anonymization.pileIdentityIDs, "moveCards:ambiguousSource");
			const finishPileSelection = this.pileOrder.prepareMove(context);
			this.movement.sources.applyHandTotalDelta(context.sourceHandSeat, context.targetHandSeat, context.handMoveCount);
			this.movement.hiddenMarks.resolver.resolveHiddenMarkCandidatesFromFullHandReveal(context);
			this.movement.resolveKnownMoveCards(context);
			this.movement.applyMoveCandidatePropagation(context);
			this.movement.moveUnknownCardsForContext(context);
			this.movement.moveKnownCardsForContext(context);
			const inferredIdentityIDs = this.identity.anonymizeRandomPileReturn(context);
			if (inferredIdentityIDs.length > 0) this.identity.insertKnown(inferredIdentityIDs, inferredIdentityIDs.length, POSITION_RANDOM, "moveCards:inferredRandomPileReturn");
			context.postMovePublicCandidates?.forEach(({ card, candidate }) => {
				if (!context.publicMovedCards.includes(card) || card.location !== candidate.zone) return;
				card.addPublicCandidate(candidate);
			});
			this.movement.createPublicMoveConstraintGroup(context);
			this.exchangeZone.completeExchangeMove();
			if (this.trackingMode === "degraded" && this.hasProtocolPileCount) {
				const expectedPileCount = pileSnapshot.pileCountBefore + (getMoveZone(context.to) === "pile" ? context.cardCount : 0) - (getMoveZone(context.from) === "pile" ? context.cardCount : 0);
				this.hasProtocolPileCount = this.getZone("pile").cards.length === expectedPileCount;
			}
			this.identity.commitPileIdentityForMove(context, pileSnapshot);
			finishPileSelection?.();
			this.resolveConstraints();
			if (trackerLogger.enabled !== false) trackerLogger.info("moveCards 完成", {
				...summarizeMoveContext(context, { includeKnownCardIDs: true }),
				publicMovedCardIDs: context.publicMovedCards.map((card) => card.id),
				movedUnknownCardIDs: context.movedUnknownCards.map((card) => card.id),
				dirtyCardCount: this.dirtyCardEvents.length,
				constraintGroupCount: this.constraintGroups.size
			});
			return true;
		}
		destroy() {
			if (this.game.room === this) this.game.bindRoom(null);
			this.players.forEach((player) => player.reset());
			this.players.clear();
			this.zones.forEach((zone) => zone.clear());
			this.trackedCards.forEach((card) => card.reset());
			this.resetMutableRoomState();
			this.moveEvents.clear();
			this.reconnection.clear();
			this.seatIDs = [];
			this.size = 0;
			this.firstID = void 0;
			this.mySeatID = void 0;
		}
	};
	var RoomLifecycleManager = class {
		view;
		logger;
		gameState;
		getSeatUIs;
		registerMoveEventHandlers;
		trackerRoom = null;
		awaitingReconnectSeats = false;
		mainHandListeners = new Set();
		unsubscribeMainHand = null;
		constructor(options) {
			this.view = options.view;
			this.logger = options.logger;
			this.gameState = options.gameState;
			this.getSeatUIs = options.getSeatUIs;
			this.registerMoveEventHandlers = options.registerMoveEventHandlers;
		}
		getRoom() {
			return this.trackerRoom;
		}
		isReady() {
			return Boolean(this.trackerRoom?.isDeckReady);
		}
		getReadyRoom() {
			return this.isReady() ? this.trackerRoom : null;
		}
		beginReconnect() {
			if (!this.trackerRoom) return;
			this.awaitingReconnectSeats = false;
			this.initRoom();
			if (!this.trackerRoom) return;
			this.degradeRoom();
			this.awaitingReconnectSeats = true;
			this.view.mount(this.trackerRoom);
		}
		degradeRoom(snapshot) {
			if (!this.trackerRoom) return;
			this.trackerRoom.degradeTracking(snapshot);
			this.view.scheduleRender();
		}
		restoreReconnectHand(snapshot) {
			if (!this.trackerRoom) return;
			this.setMySeatID(snapshot.SeatIndex, { overwrite: true });
			this.trackerRoom.degradeTracking();
			this.trackerRoom.restoreReconnectHand(snapshot);
			this.view.scheduleRender();
		}
		updateSeatLabel(seatID) {
			if (this.trackerRoom) this.view.updateSeatLabel?.(this.trackerRoom, seatID);
		}
		getMainHandCardIDs() {
			return this.trackerRoom?.mainHand.snapshot ?? null;
		}
		subscribeMainHandCardIDs(listener) {
			this.mainHandListeners.add(listener);
			return () => this.mainHandListeners.delete(listener);
		}
		initRoom() {
			if (this.awaitingReconnectSeats) {
				this.awaitingReconnectSeats = false;
				return;
			}
			try {
				this.trackerRoom?.destroy();
				this.gameState.beginPlayback();
				const room = new Room({ gameState: this.gameState });
				this.trackerRoom = room;
				this.bindMainHandProjection(room);
				this.registerMoveEventHandlers(room);
			} catch (error) {
				if (this.logger.enabled !== false) this.logger.error("Room 初始化失败", error);
				this.view.unmount();
				if (this.trackerRoom) {
					this.trackerRoom.destroy();
					this.trackerRoom = null;
				} else this.gameState.bindRoom(null);
			}
		}
		initDeck(cardIDs) {
			if (!this.trackerRoom) return;
			this.trackerRoom.initDeck(cardIDs);
			this.view.mount(this.trackerRoom);
		}
		registerPlayers(infos, currentUserID) {
			if (!this.trackerRoom) return;
			this.trackerRoom.registerPlayers(infos, currentUserID);
			if (this.trackerRoom.firstID !== void 0) {
				this.trackerRoom.updateFixedViewIds();
				this.getSeatUIs();
			}
			this.view.mount(this.trackerRoom);
			this.view.scheduleRender();
		}
		setMySeatID(seatID, options = {}) {
			if (!this.trackerRoom) return;
			const mySeatID = this.trackerRoom.mySeatID;
			if (mySeatID !== void 0 && !options.overwrite) return;
			const normalizedSeatID = Number(seatID);
			if (!this.trackerRoom.players.has(normalizedSeatID)) return;
			if (mySeatID === normalizedSeatID) return;
			this.trackerRoom.setMySeatID(normalizedSeatID);
			this.trackerRoom.updateFixedViewIds();
			this.trackerRoom.mainHand.refresh();
			this.getSeatUIs();
			this.view.scheduleRender();
		}
		setPlayerShowStatuses(statuses) {
			if (!this.trackerRoom?.setPlayerShowStatuses(statuses)) return;
			this.getSeatUIs();
			this.view.scheduleRender();
		}
		setFirstHand(seatID) {
			if (!this.trackerRoom) return;
			try {
				const firstID = this.trackerRoom.firstID;
				if (firstID !== void 0) {
					if (firstID !== seatID && this.logger.enabled !== false) this.logger.warn("先手座位重复设置且不一致，已忽略", {
						currentSeatID: firstID,
						receivedSeatID: seatID
					});
					return;
				}
				this.trackerRoom.setFirstHand(seatID);
				this.getSeatUIs();
				this.view.scheduleRender();
			} catch (error) {
				if (this.logger.enabled !== false) this.logger.error("先手同步失败", error);
			}
		}
		scheduleRender() {
			const readyRoom = this.getReadyRoom();
			if (!readyRoom) return;
			readyRoom.markViewDirty("tracker-controller-render");
			this.view.scheduleRender();
		}
		destroyRoom() {
			this.awaitingReconnectSeats = false;
			try {
				this.view.unmount();
				if (this.trackerRoom) {
					this.trackerRoom.destroy();
					this.trackerRoom = null;
				} else this.gameState.bindRoom(null);
				this.unsubscribeMainHand?.();
				this.unsubscribeMainHand = null;
			} catch (error) {
				if (this.logger.enabled !== false) this.logger.error("Room 销毁失败", error);
			}
		}
		bindMainHandProjection(room) {
			this.unsubscribeMainHand?.();
			this.unsubscribeMainHand = room.mainHand.subscribe(() => {
				this.mainHandListeners.forEach((listener) => listener());
			});
		}
	};
	var MOVE_EVENT_SUMMARY_OPTIONS = {
		normalizeCardIDs: true,
		includeEventCardCount: true,
		includeSourceCards: true
	};
	var noopView = {
		mount(_room) {},
		unmount() {},
		scheduleRender() {}
	};
	var noopLogger = {
		enabled: false,
		debug() {},
		info() {},
		warn() {}
	};
	var TrackerController = class {
		controllerView;
		controllerLogger;
		gameState;
		lifecycle;
		revealService;
		constructor({ view = noopView, gameState = Game, getSeatUIs = () => {}, logger = {}, registerMoveEventHandlers = registerDefaultMoveEventHandlers } = {}) {
			this.controllerView = {
				...noopView,
				...view
			};
			this.controllerLogger = {
				...noopLogger,
				...logger,
				error: logger.error?.bind(logger) ?? ((...args) => trackerLogger.error(...args)),
				get enabled() {
					return logger.enabled ?? true;
				}
			};
			this.gameState = gameState;
			this.lifecycle = new RoomLifecycleManager({
				view: this.controllerView,
				logger: this.controllerLogger,
				gameState: this.gameState,
				getSeatUIs,
				registerMoveEventHandlers
			});
			this.revealService = new RevealService(this.controllerLogger);
		}
		getTrackerRoom() {
			return this.lifecycle.getRoom();
		}
		isTrackerReady() {
			return this.lifecycle.isReady();
		}
		getReadyTrackerRoom() {
			return this.lifecycle.getReadyRoom();
		}
		beginTrackerReconnect() {
			this.lifecycle.beginReconnect();
		}
		degradeTrackerRoom(snapshot) {
			this.lifecycle.degradeRoom(snapshot);
		}
		restoreTrackerReconnectHand(snapshot) {
			this.lifecycle.restoreReconnectHand(snapshot);
		}
		getTrackedPlayerHandCardIDs(seatID) {
			return this.getReadyTrackerRoom()?.getPlayerHandCardIDs(seatID) ?? [];
		}
		updateTrackerSeatLabel(seatID) {
			this.lifecycle.updateSeatLabel(seatID);
		}
		getMainHandCardIDs() {
			return this.lifecycle.getMainHandCardIDs();
		}
		subscribeMainHandCardIDs(listener) {
			return this.lifecycle.subscribeMainHandCardIDs(listener);
		}
		initTrackerRoom() {
			this.lifecycle.initRoom();
		}
		initTrackerDeck(cardIDs) {
			this.lifecycle.initDeck(cardIDs);
		}
		registerTrackerPlayers(infos, currentUserID) {
			this.lifecycle.registerPlayers(infos, currentUserID);
		}
		setTrackerMySeatID(seatID, options = {}) {
			this.lifecycle.setMySeatID(seatID, options);
		}
		setTrackerPlayerShowStatuses(statuses) {
			this.lifecycle.setPlayerShowStatuses(statuses);
		}
		setTrackerFirstHand(seatID) {
			this.lifecycle.setFirstHand(seatID);
		}
		scheduleTrackerRender() {
			this.lifecycle.scheduleRender();
		}
		syncTrackerMove(input, source = input) {
			const readyRoom = this.getReadyTrackerRoom();
			if (!readyRoom) return;
			const raw = Object.freeze({
				...source,
				CardIDs: Object.freeze([...source.CardIDs])
			});
			const patched = {
				...input,
				CardIDs: [...input.CardIDs]
			};
			try {
				const openingFlow = applyOpeningMoveFlow(patched, this.gameState);
				if (openingFlow.inferredRecordSeatID !== void 0) this.setTrackerMySeatID(openingFlow.inferredRecordSeatID);
				const skillRules = readyRoom.getSkillMoveRules(patched.SpellID);
				Object.assign(patched, normalizeTrackerMovePosition(patched, skillRules.positionRule));
				if (this.controllerLogger.enabled !== false) this.controllerLogger.info(getProtocolMoveSpecialLabel(patched) ?? "移动协议输入", {
					raw: this.summarizeProtocolMove(raw),
					patched: this.summarizeProtocolMove(patched)
				});
				if (readyRoom.beforeNormalizeMove(patched, raw) === "defer") return;
				if (hasMixedTrackerMoveVisibility(patched)) {
					if (this.controllerLogger.enabled !== false) this.controllerLogger.warn("移动协议明暗牌混合，按暗牌处理", {
						raw,
						patched
					});
					patched.CardIDs = [];
				}
				const normalizedEvent = normalizeMoveEvent(patched, raw, skillRules.sameZoneShowMode);
				if (this.controllerLogger.enabled !== false) this.controllerLogger.debug("移动事件归一化", summarizeMoveEvent(normalizedEvent, MOVE_EVENT_SUMMARY_OPTIONS));
				const event = readyRoom.decorateMoveEvent(normalizedEvent);
				if (normalizedEvent.from !== event.from && this.controllerLogger.enabled !== false) this.controllerLogger.info("移动事件来源修正", {
					cardIDs: event.cardIDs,
					from: normalizedEvent.from,
					correctedFrom: event.from
				});
				if (event.type === "noop") {
					if (this.controllerLogger.enabled !== false) this.controllerLogger.info("移动事件跳过", summarizeMoveEvent(event, MOVE_EVENT_SUMMARY_OPTIONS));
					return;
				}
				const branch = event.type === "resolveConstraints" || event.type === "revealPublicCandidate" || event.type === "showCards" || event.type === "shuffleDiscardIntoPile" ? event.type : "moveCards";
				if (this.controllerLogger.enabled !== false) this.controllerLogger.info(`移动事件分支: ${branch}`, summarizeMoveEvent(event, MOVE_EVENT_SUMMARY_OPTIONS));
				if (branch === "resolveConstraints") {
					readyRoom.resolveConstraints();
					this.controllerView.scheduleRender();
					return;
				}
				if (branch === "revealPublicCandidate") {
					if (!this.revealService.revealPublicCandidateCards(readyRoom, event)) return;
				} else if (branch === "showCards") {
					if (!this.revealService.showTrackerCards(readyRoom, event)) return;
				} else if (branch === "shuffleDiscardIntoPile") readyRoom.shufflePile({ cardCount: event.cardCount });
				else if (!readyRoom.moveCards(event.cardIDs, {
					from: event.from,
					to: event.to,
					triggerSpellID: event.protocol.SpellID,
					...event.options,
					pileIdentityEvent: event
				})) {
					if (this.controllerLogger.enabled !== false) this.controllerLogger.warn("移动来源解析失败，已取消本次 tracker 移动", { cardIDs: event.cardIDs });
					return;
				}
				const postIntents = readyRoom.afterMoveCommitted(event);
				readyRoom.notifyCardsRevealed(event.cardIDs);
				if (postIntents.length > 0) this.executeSkillIntents(readyRoom, postIntents);
				this.controllerView.scheduleRender();
			} catch (e) {
				if (this.controllerLogger.enabled !== false) this.controllerLogger.error("移动同步异常，已跳过本次 tracker 更新", e, this.summarizeProtocolMove(raw));
			}
		}
		revealTrackerCards(target = {}, cardIDs = []) {
			const readyRoom = this.getReadyTrackerRoom();
			if (!readyRoom) return;
			if (this.revealService.revealTrackerCards(readyRoom, target, cardIDs)) this.controllerView.scheduleRender();
		}
		revealTrackerCardsInZone(protocolZone, cardIDs = []) {
			const readyRoom = this.getReadyTrackerRoom();
			if (!readyRoom) return;
			if (this.revealService.revealTrackerCardsInZone(readyRoom, protocolZone, cardIDs)) this.controllerView.scheduleRender();
		}
		dispatchSkillProtocolEvent(event) {
			const readyRoom = this.getReadyTrackerRoom();
			if (!readyRoom) return;
			try {
				const previousCardSeq = readyRoom.dirtyCardSeq;
				const intents = readyRoom.dispatchSkillProtocolEvent(event);
				if (intents.length > 0) this.executeSkillIntents(readyRoom, intents);
				else if (readyRoom.dirtyCardSeq !== previousCardSeq) this.controllerView.scheduleRender();
			} catch (error) {
				if (this.controllerLogger.enabled !== false) this.controllerLogger.error("技能协议处理失败", error, event);
			}
		}
		destroyTrackerRoom() {
			this.lifecycle.destroyRoom();
		}
		executeSkillIntents(room, intents) {
			for (const intent of intents) if (intent.type === "move") this.syncTrackerMove(intent.move.patched, intent.move.raw);
			else if (intent.type === "reveal") this.revealTrackerCards(intent.target, intent.cardIDs);
			else if (intent.type === "revealInZone") this.revealTrackerCardsInZone(intent.protocolZone, intent.cardIDs);
			else if (intent.type === "resolveConstraints") {
				room.resolveConstraints();
				this.controllerView.scheduleRender();
			}
		}
		summarizeProtocolMove(msg) {
			return {
				CardIDs: [...msg.CardIDs],
				CardCount: msg.CardCount,
				FromZone: msg.FromZone,
				FromID: msg.FromID,
				FromZoneParam: msg.FromZoneParam,
				FromPosition: msg.FromPosition,
				ToZone: msg.ToZone,
				ToID: msg.ToID,
				ToZoneParam: msg.ToZoneParam,
				ToPosition: msg.ToPosition,
				MoveType: msg.MoveType,
				SpellID: msg.SpellID
			};
		}
	};
	var notificationQueue = [];
	var isNotificationShowing = false;
	var currentTimeout = null;
	var TOOLTIP_BG = "url('https://web.sanguosha.com/220/h5_2/res/assets/bigPng/propGet.png')";
	var TOOLTIP_STYLE = {
		position: "fixed",
		top: "20px",
		left: "50%",
		zIndex: "2147483647",
		display: "flex",
		alignItems: "center",
		justifyContent: "center",
		padding: "12px 24px",
		borderRadius: "4px",
		backgroundColor: "transparent",
		backgroundImage: TOOLTIP_BG,
		backgroundSize: "100% 100%",
		fontSize: "16px",
		fontFamily: "-apple-system, BlinkMacSystemFont, \"Segoe UI\", Tahoma, Arial, sans-serif",
		whiteSpace: "nowrap",
		overflow: "hidden",
		pointerEvents: "auto",
		transform: "translateX(-50%)",
		textShadow: "0 0 4px rgba(0,0,0,0.6)",
		transition: "opacity 0.3s ease, visibility 0.3s ease"
	};
	function applyTooltipStyle(el, className, visible = false) {
		Object.assign(el.style, TOOLTIP_STYLE, {
			color: "#f2de9c",
			opacity: visible ? "1" : "0",
			visibility: visible ? "visible" : "hidden"
		});
	}
	function addTooltip(text, id = "acTooltip", duration = 1e4, className = "", clickCallback = null, shouldUpdate = false) {
		if (shouldUpdate) updateOrCreateTooltip(text, id, duration, className);
		else {
			notificationQueue.push({
				text,
				id,
				duration,
				className,
				clickCallback
			});
			if (!isNotificationShowing) showNextNotification();
		}
	}
	function updateOrCreateTooltip(text, id, duration, className) {
		let element = document.getElementById(id);
		if (!element) {
			element = document.createElement("div");
			element.id = id;
			element.className = "ac-tooltip " + className;
			document.body.appendChild(element);
		}
		element.innerHTML = text;
		element.className = "ac-tooltip " + className;
		applyTooltipStyle(element, className);
		element.onclick = () => {
			removeTooltip(id);
		};
		setTimeout(() => {
			element.classList.remove("hide");
			element.classList.add("show");
			applyTooltipStyle(element, className, true);
		}, 50);
		if (currentTimeout) clearTimeout(currentTimeout);
		currentTimeout = setTimeout(() => removeTooltip(id), duration);
	}
	function showNextNotification() {
		if (notificationQueue.length === 0) {
			isNotificationShowing = false;
			return;
		}
		isNotificationShowing = true;
		const { text, id, duration, className, clickCallback } = notificationQueue.shift();
		const ele = document.getElementById(id);
		ele && ele.remove();
		const uniqueId = id + "-" + new Date().getTime();
		const div = document.createElement("div");
		div.id = uniqueId;
		div.className = "ac-tooltip " + className;
		div.innerHTML = text;
		applyTooltipStyle(div, className);
		document.body.appendChild(div);
		if (clickCallback && typeof clickCallback === "function") div.addEventListener("click", clickCallback);
		div.addEventListener("click", () => {
			removeTooltip(uniqueId);
			showNextNotification();
		});
		setTimeout(() => {
			div.classList.remove("hide");
			div.classList.add("show");
			applyTooltipStyle(div, className, true);
		}, 50);
		if (duration) setTimeout(() => {
			removeTooltip(uniqueId);
			showNextNotification();
		}, duration);
		else isNotificationShowing = false;
	}
	function removeTooltip(id) {
		const ele = document.getElementById(id);
		if (ele) {
			ele.classList.remove("show");
			ele.classList.add("hide");
			applyTooltipStyle(ele, ele.classList.contains("green") ? "green" : "", false);
			setTimeout(() => {
				ele && ele.remove();
			}, 300);
		}
	}
	var correction = [
		["10", "⒑"],
		["1", "⒈"],
		["2", "⒉"],
		["3", "⒊"],
		["4", "⒋"],
		["5", "⒌"],
		["6", "⒍"],
		["7", "⒎"],
		["8", "⒏"],
		["9", "⒐"],
		["J", "Ⓙ"],
		["Q", "Ⓠ"],
		["K", "Ⓚ"],
		["+", " "]
	];
	async function toClipboard(text, filter) {
		if (filter) correction.forEach(([from, to]) => {
			text = text.replaceAll(from, to);
		});
		try {
			await navigator.clipboard.writeText(text);
			addTooltip("复制成功！");
			return true;
		} catch (error) {
			console.info("Copy to clipboard failed.", error);
			return false;
		}
	}
	var USER_INFO_SELECTORS = ["#uuid", "#nickName"];
	function getUserInfoCopyValue(element) {
		const text = element.textContent ?? "";
		const separatorIndex = text.indexOf("：");
		return separatorIndex === -1 ? text : text.slice(separatorIndex + 1);
	}
	function copyUserInfo(value) {
		return toClipboard(value, false);
	}
	function getDefaultRoot() {
		return typeof document === "undefined" ? null : document;
	}
	function executeEmbeddedScripts(container) {
		container.querySelectorAll("script").forEach((oldScript) => {
			const newScript = document.createElement("script");
			if (oldScript.src) {
				newScript.src = oldScript.src;
				newScript.async = oldScript.async;
			} else newScript.textContent = oldScript.textContent;
			document.body.appendChild(newScript);
			oldScript.remove();
		});
	}
	function getPanelContentInner(panelContent) {
		if (!panelContent) return null;
		let inner = panelContent.querySelector(":scope > .panel-content-inner");
		if (!inner) {
			inner = panelContent.ownerDocument.createElement("div");
			inner.className = "panel-content-inner";
			while (panelContent.firstChild) inner.appendChild(panelContent.firstChild);
			panelContent.appendChild(inner);
		}
		return inner;
	}
	function bindPanelHeaders() {
		document.querySelectorAll(".panel-header").forEach((header) => {
			const panelContent = header.nextElementSibling;
			if (!panelContent?.classList?.contains("panel-content")) return;
			getPanelContentInner(panelContent);
			header.addEventListener("click", function() {
				this.classList.toggle("active");
			});
		});
	}
	function bindTabBar({ root = getDefaultRoot() } = {}) {
		if (!root) return;
		const tabBtns = root.querySelectorAll(".tab-btn");
		const tabPanels = root.querySelectorAll(".tab-panel");
		tabBtns.forEach((btn) => {
			btn.addEventListener("click", () => {
				tabBtns.forEach((b) => b.classList.remove("active"));
				tabPanels.forEach((p) => p.classList.remove("active"));
				btn.classList.add("active");
				const targetId = btn.dataset.tab;
				const target = targetId ? root.querySelector(`#${targetId}`) : null;
				if (target) target.classList.add("active");
			});
		});
	}
	function bindUserInfoCopyActions({ root = getDefaultRoot(), copy = copyUserInfo } = {}) {
		if (!root) return;
		USER_INFO_SELECTORS.forEach((selector) => {
			const element = root.querySelector(selector);
			if (!element) return;
			const handleCopy = () => {
				copy(getUserInfoCopyValue(element));
			};
			element.onclick = handleCopy;
			element.onkeydown = (e) => {
				if (e.key === "Enter" || e.key === " ") {
					e.preventDefault();
					handleCopy();
				}
			};
		});
	}
	function initInjectedInterface({ container, expandJiePanel, bindDelegatedTooltips }) {
		executeEmbeddedScripts(container);
		bindPanelHeaders();
		bindTabBar({ root: container });
		bindUserInfoCopyActions({ root: container });
		expandJiePanel();
		bindDelegatedTooltips();
	}
	var TRACKER_ROOT_ID = "tracker-shell";
	var TRACKER_OVERLAY_SELECTOR = "#seatUI .shoupai, #seatUI .markedCard";
	var trackerHidden = false;
	var shortcutBound = false;
	function applyTrackerVisibility(targetDoc = document) {
		const trackerRoot = targetDoc.getElementById(TRACKER_ROOT_ID);
		if (trackerRoot) trackerRoot.style.display = trackerHidden ? "none" : "";
		targetDoc.querySelectorAll(TRACKER_OVERLAY_SELECTOR).forEach((element) => {
			if (trackerHidden) element.style.display = "none";
			else element.style.removeProperty("display");
		});
	}
	function reapplyHiddenTrackerVisibility(targetDoc = document) {
		if (!trackerHidden) return;
		applyTrackerVisibility(targetDoc);
	}
	function bindTrackerVisibilityShortcut() {
		if (shortcutBound) return;
		window.addEventListener("keydown", handleTrackerVisibilityShortcut, true);
		shortcutBound = true;
		applyTrackerVisibility();
	}
	function handleTrackerVisibilityShortcut(event) {
		if (!(event.code === "KeyH" || event.key?.toLowerCase() === "h") || !event.ctrlKey || !event.shiftKey || event.altKey || event.metaKey || event.repeat || event.isComposing || isEditableTarget(event.target)) return;
		event.preventDefault();
		event.stopPropagation();
		trackerHidden = !trackerHidden;
		applyTrackerVisibility();
	}
	function isEditableTarget(target) {
		if (!(target instanceof Element)) return false;
		return Boolean(target.closest("input, textarea, select, [contenteditable]:not([contenteditable=\"false\"])"));
	}
	var COLOR_MAP = [
		"",
		"heart",
		"diamond",
		"spade",
		"club",
		"hongsha",
		"heisha"
	];
	var DISCARD_FILTERS = [
		{
			color: 0,
			label: "全部",
			title: "全部弃牌"
		},
		{
			color: 1,
			label: "♥",
			title: "红桃"
		},
		{
			color: 2,
			label: "♦",
			title: "方片"
		},
		{
			color: 3,
			label: "♠",
			title: "黑桃"
		},
		{
			color: 4,
			label: "♣",
			title: "梅花"
		}
	];
	function buildCardTypeButtons(room, doc, onQuery) {
		const counter = room.counter;
		const instance = CardConfig.GetInstance();
		for (const id of [
			"type1",
			"type2",
			"type3",
			"type4",
			"discardFilters"
		]) doc.getElementById(id)?.replaceChildren();
		for (const name of Object.keys(counter.nameIndex)) {
			const ids = counter.nameIndex[name];
			if (!ids || !ids.size) continue;
			const sampleId = [...ids][0];
			const type = instance.getCard(sampleId)?.type ?? 1;
			const container = doc.getElementById("type" + type);
			if (!container) continue;
			const button = doc.createElement("button");
			button.id = name;
			button.className = "cardType";
			button.textContent = name;
			button.onclick = () => onQuery("nameIndex", name);
			container.appendChild(button);
		}
		const numberContainer = doc.getElementById("type4");
		for (let number = 0; number < counter.numberIndex.length; number++) {
			const set = counter.numberIndex[number];
			if (!set || !set.size) continue;
			if (!numberContainer) break;
			const button = doc.createElement("button");
			button.id = "number" + number;
			button.className = "cardType";
			button.textContent = number === 0 ? "闪电牌" : String(n2N(number));
			button.onclick = () => onQuery("numberIndex", number);
			numberContainer.appendChild(button);
		}
		const discardContainer = doc.getElementById("discardFilters");
		if (!discardContainer) return;
		for (const { color, label, title } of DISCARD_FILTERS) {
			const button = doc.createElement("button");
			button.type = "button";
			button.id = "discardColor" + color;
			button.className = "cardType";
			button.textContent = label;
			button.title = title;
			button.setAttribute("aria-pressed", "false");
			button.onclick = () => {
				if (color === 0) {
					onQuery("statusIndex", CARD_INSTANCE_STATUS.DISCARD);
					return;
				}
				onQuery("colorIndex", color, CARD_INSTANCE_STATUS.DISCARD);
			};
			discardContainer.appendChild(button);
		}
	}
	function renderStatistics(room, doc) {
		const counter = room.counter;
		const hasFullHistory = room.trackingMode === "full";
		const pileSet = counter.statusIndex[CARD_INSTANCE_STATUS.UNKNOWN];
		for (const name of Object.keys(counter.nameIndex)) {
			const n = countInSet(counter.nameIndex[name], pileSet);
			const lb = doc.getElementById(name);
			if (!lb) continue;
			lb.textContent = hasFullHistory && n > 1 ? n + name : name;
			lb.className = n > 0 ? "cardType active" : "cardType inactive";
		}
		for (let number = 0; number < counter.numberIndex.length; number++) {
			const set = counter.numberIndex[number];
			if (!set || !set.size) continue;
			const n = countInSet(set, pileSet);
			const lb = doc.getElementById("number" + number);
			if (!lb) continue;
			const numText = number === 0 ? "电" : String(n2N(number));
			lb.textContent = hasFullHistory && n > 1 ? `${numText}*${n}` : numText;
			lb.className = n > 0 ? "cardType active" : "cardType inactive";
		}
		for (let c = 1; c <= 6; c++) {
			const set = counter.colorIndex[c];
			if (!set) continue;
			const n = countInSet(set, pileSet);
			const lb = doc.getElementById(COLOR_MAP[c]);
			if (!lb) continue;
			lb.innerHTML = lb.innerHTML.replace(/-?\d+|\?/, hasFullHistory ? String(n) : "?");
		}
		const discardSet = counter.statusIndex[CARD_INSTANCE_STATUS.DISCARD];
		const query = counter.currentQuery;
		const showingDiscard = query?.status === CARD_INSTANCE_STATUS.DISCARD || query?.dimension === "statusIndex" && query.key === CARD_INSTANCE_STATUS.DISCARD;
		const selectedColor = query?.dimension === "colorIndex" ? query.key : 0;
		for (const { color, label, title } of DISCARD_FILTERS) {
			const button = doc.getElementById("discardColor" + color);
			if (!button) continue;
			const count = color === 0 ? discardSet.size : countInSet(counter.colorIndex[color], discardSet);
			button.textContent = color === 0 ? label : `${label} ${count}`;
			button.className = count > 0 ? "cardType active" : "cardType inactive";
			button.title = `${title}：${count} 张`;
			button.setAttribute("aria-label", `${title}：${count} 张`);
			button.setAttribute("aria-pressed", String(showingDiscard && selectedColor === color));
		}
	}
	function countInSet(set, target) {
		let n = 0;
		for (const id of set) if (target.has(id)) n++;
		return n;
	}
	var publicLabels = {
		outside: "游戏外",
		pile: "牌堆",
		discard: "弃牌堆",
		exile: "销毁",
		exchange: "交换临时区",
		process: "处理区"
	};
	function getCardLocationDescription(card, context) {
		if (card.suspended) return "位置发散，暂停追踪";
		const ambiguousDescription = context.ambiguousKnownIndex.describe(card.id);
		if (ambiguousDescription) return ambiguousDescription;
		if (card.location === "popup") return `弹窗区 ${card.popupSpaceID}`;
		if (card.location !== "player") return publicLabels[card.location] ?? "未知";
		const playerCandidates = getPlayerLocationCandidates(card.locationCandidates);
		if (playerCandidates.length > 0) return playerCandidates.map((candidate) => `${context.formatSeatPrefix(candidate.seatID)}${getSubZoneName(candidate.subZone)}`).join("/");
		if (card.subZone === null) return "未知";
		const zoneName = getSubZoneName(card.subZone);
		return Array.from(card.seats, (seatID) => `${context.formatSeatPrefix(seatID)}${zoneName}`).join("/");
	}
	var STATUS_COLORS = [
		"",
		"cyan",
		"#23201d",
		"green"
	];
	var STATUS_LABELS = [
		"牌堆",
		"",
		"弃牌堆",
		"销毁"
	];
	var CARD_BUTTON_CLASS = "shoupai";
	var RED_CARD_CLASS = "red-card";
	var UNKNOWN_CARD_CLASS = "unknown-card";
	function getCardRenderKey(card, room, ambiguous = false) {
		return JSON.stringify([
			card.id,
			card.isKnown,
			card.subZone,
			card.spellID,
			card.color,
			getCardFaceHtml(card),
			getCardLocationDescription(card, room),
			ambiguous
		]);
	}
	function getQueryRenderKey(inst, status, room) {
		const card = room.cardIndex.get(inst.id);
		return JSON.stringify([
			inst.id,
			status,
			inst.color,
			getCardFaceHtml(inst),
			status === 1 && card ? getCardLocationDescription(card, room) : STATUS_LABELS[status]
		]);
	}
	function createCardButton(doc, card, room, options = {}) {
		const button = doc.createElement("button");
		button.classList.add(CARD_BUTTON_CLASS);
		button.id = "card" + card.id;
		button.classList.toggle(RED_CARD_CLASS, card.color > 0 && card.color <= 2);
		button.innerHTML = getCardFaceHtml(card);
		button.title = getCardLocationDescription(card, room);
		if (options.ambiguous) {
			button.classList.add("candidate-card");
			button.setAttribute("aria-disabled", "true");
		}
		return button;
	}
	function createUnknownButton(doc, count) {
		const button = doc.createElement("button");
		button.classList.add(CARD_BUTTON_CLASS, UNKNOWN_CARD_CLASS);
		button.disabled = true;
		button.innerHTML = count === null ? "?" : count > 1 ? `${count}` : "暗";
		button.title = count === null ? "暗牌数量未知" : `${count} 张暗牌`;
		return button;
	}
	function createQueryButton(doc, inst, key, room) {
		const button = doc.createElement("button");
		button.classList.add(CARD_BUTTON_CLASS);
		button.classList.toggle(RED_CARD_CLASS, inst.color > 0 && inst.color <= 2);
		button.id = "Qcard" + inst.id;
		button.innerHTML = getCardFaceHtml(inst);
		button.style.backgroundColor = STATUS_COLORS[key] ?? "";
		if (key === 1) {
			const card = room?.cardIndex.get(inst.id);
			button.title = card && room ? getCardLocationDescription(card, room) : "";
		} else button.title = STATUS_LABELS[key] ?? "";
		return button;
	}
	var KEY_ATTRIBUTE = "data-tracker-render-key";
	var SIGNATURE_ATTRIBUTE = "data-tracker-render-signature";
	var NODE_SELECTOR = ":scope > .shoupai, :scope > .markedCard";
	function reconcileRenderedItems(container, items) {
		const currentNodes = Array.from(container.querySelectorAll(NODE_SELECTOR));
		const currentByKey = new Map(currentNodes.map((node) => [node.getAttribute(KEY_ATTRIBUTE), node]));
		const retained = new Set();
		const nextNodes = items.map((item) => {
			const current = currentByKey.get(item.key);
			if (current?.getAttribute(SIGNATURE_ATTRIBUTE) === item.signature) {
				retained.add(current);
				return current;
			}
			const node = item.create();
			node.setAttribute(KEY_ATTRIBUTE, item.key);
			node.setAttribute(SIGNATURE_ATTRIBUTE, item.signature);
			return node;
		});
		currentNodes.forEach((node) => {
			if (!retained.has(node)) node.remove();
		});
		let cursor = container.querySelector(NODE_SELECTOR);
		const fragment = container.ownerDocument.createDocumentFragment();
		for (const node of nextNodes) {
			if (node === cursor) {
				if (fragment.childNodes.length > 0) container.insertBefore(fragment, cursor);
				cursor = nextRenderedSibling(node);
				continue;
			}
			fragment.appendChild(node);
		}
		if (fragment.childNodes.length > 0) container.insertBefore(fragment, cursor);
	}
	function nextRenderedSibling(node) {
		let sibling = node.nextElementSibling;
		while (sibling && !sibling.matches(".shoupai, .markedCard")) sibling = sibling.nextElementSibling;
		return sibling;
	}
	function renderQueryPanel(room, doc) {
		const div = doc.getElementById("cardTypeDetail");
		if (!div) return;
		const counter = room.counter;
		const query = counter.currentQuery;
		const showingDiscard = query?.status === CARD_INSTANCE_STATUS.DISCARD || query?.dimension === "statusIndex" && query.key === CARD_INSTANCE_STATUS.DISCARD;
		div.dataset.queryStatus = showingDiscard ? "discard" : "";
		const querySet = counter.querySet;
		if (querySet.size === 0) {
			div.replaceChildren();
			if (showingDiscard) div.textContent = "暂无符合条件的弃牌";
			return;
		}
		const instance = CardConfig.GetInstance();
		const grouped = CARD_INSTANCE_STATUSES.map(() => []);
		const cardInstances = counter.cardInstances;
		instance.cardIDsOrder.filter((id) => querySet.has(id)).forEach((id) => {
			const inst = cardInstances[id];
			if (!inst) return;
			grouped[inst.status]?.push(inst);
		});
		const items = [];
		grouped.forEach((insts, index) => {
			const status = CARD_INSTANCE_STATUSES[index];
			insts.forEach((inst) => {
				items.push({
					key: "query:" + inst.id,
					signature: getQueryRenderKey(inst, status, room),
					create: () => createQueryButton(doc, inst, status, room)
				});
			});
		});
		if (div.childElementCount === 0) div.textContent = "";
		reconcileRenderedItems(div, items);
	}
	var OVERFLOW_TOLERANCE_PX = 4;
	var tokens = new WeakMap();
	function isEllipsisHost(el) {
		if (!el || typeof el !== "object") return false;
		const obj = el;
		const cl = obj.classList;
		return typeof cl?.add === "function" && typeof cl?.remove === "function" && typeof obj.clientHeight === "number" && typeof obj.scrollHeight === "number";
	}
	function nextToken(el) {
		const t = (tokens.get(el) ?? 0) + 1;
		tokens.set(el, t);
		return t;
	}
	function checkEllipsisOverflow(el, threshold) {
		if (!isEllipsisHost(el)) return;
		const token = nextToken(el);
		requestAnimationFrame(() => {
			if (tokens.get(el) !== token) return;
			const limit = threshold ?? el.clientHeight;
			if (el.clientHeight > 0 && el.scrollHeight > limit + OVERFLOW_TOLERANCE_PX) el.classList.add("show-ellipsis");
			else el.classList.remove("show-ellipsis");
		});
	}
	function invalidateEllipsisOverflow(el) {
		if (!isEllipsisHost(el)) return;
		nextToken(el);
		el.classList.remove("show-ellipsis");
	}
	var MARK_SPELL_IDS = new Set([
		700,
		821,
		3040,
		3657,
		3685,
		259,
		3818
	]);
	function getPileDisplayCards(cards) {
		return [...cards].reverse();
	}
	function initPlayerHandContainers(doc, room) {
		const panel = getPlayerHandPanel(doc);
		if (!panel) return;
		panel.replaceChildren();
		const playerCount = Math.max(room.size, room.players.size);
		for (let displayID = 1; displayID <= playerCount; displayID++) panel.appendChild(createPlayerHandContainer(doc, displayID));
	}
	function createPlayerHandContainer(doc, displayID) {
		const body = doc.createElement("div");
		body.className = "order-body No" + displayID;
		body.id = String(displayID);
		body.style.setProperty("--No-content", `'${getDisplayIdLabel(displayID)}号位'`);
		return body;
	}
	function syncPlayerHandContainers(doc, room) {
		const panel = getPlayerHandPanel(doc);
		if (!panel) return false;
		const playersByDisplayID = new Map();
		for (const player of room.players.values()) {
			const viewID = room.getFixedViewId(player.seatID);
			if (viewID !== void 0) playersByDisplayID.set(viewID + 1, player);
		}
		let changed = false;
		for (const container of panel.querySelectorAll(":scope > .order-body")) {
			const displayID = Number(container.id);
			const player = playersByDisplayID.get(displayID);
			const seatID = player ? String(player.seatID) : "";
			const display = player ? "" : "none";
			if (player) updatePlayerSeatLabel(doc, {
				fixedViewId: displayID,
				generals: player.generals
			}, room.game.orderLabels);
			if (container.dataset.seatId === seatID && container.style.display === display) continue;
			container.dataset.seatId = seatID;
			container.style.display = display;
			container.replaceChildren();
			changed = true;
		}
		return changed;
	}
	function updatePlayerSeatLabel(doc, player, orderLabels) {
		const fixedViewId = player.fixedViewId;
		if (fixedViewId === void 0) return;
		const container = doc.getElementById(String(fixedViewId));
		if (!container) return;
		const label = `"${formatPlayerSeatLabel(player, { orderLabels })}"`;
		if (container.style.getPropertyValue("--No-content") !== label) container.style.setProperty("--No-content", label);
	}
	function renderPlayerHand(doc, player, room) {
		const displayID = Number(player.fixedViewId);
		if (!Number.isFinite(displayID)) return;
		const body = getPlayerHandPanel(doc)?.querySelector(":scope > .order-body.No" + displayID);
		if (!body) return;
		const items = [];
		for (const card of player.knownHandCards) items.push(createHandCardItem(doc, card, room, "known"));
		for (const card of player.candidateHandCards) items.push(createHandCardItem(doc, card, room, "candidate", true));
		const markSpell = SkillsConfig.GetInstance().markSpell;
		player.markCards.forEach((cards, spellID) => {
			if (!MARK_SPELL_IDS.has(spellID)) return;
			if (!cards || !cards.length) return;
			const label = markSpell[spellID];
			items.push({
				key: "mark:" + spellID,
				signature: JSON.stringify([label, cards.map((card) => getCardRenderKey(card, room, card.locationCandidates.some((candidate) => candidate.type === "player")))]),
				create: () => createMarkedCardNode(doc, spellID, cards, label, room)
			});
		});
		reconcileRenderedItems(body, items);
		syncSeatOverlayHand(doc, displayID, body);
	}
	function createHandCardItem(doc, card, room, kind, ambiguous = false) {
		return {
			key: "hand:" + kind + ":" + card.id,
			signature: getCardRenderKey(card, room, ambiguous),
			create: () => createCardButton(doc, card, room, { ambiguous })
		};
	}
	function createMarkedCardNode(doc, spellID, cards, configuredLabel, room) {
		const markedCard = doc.createElement("div");
		markedCard.className = "markedCard";
		const label = configuredLabel ?? String(spellID);
		const mark = doc.createElement("span");
		mark.className = "mark";
		mark.textContent = label;
		markedCard.appendChild(mark);
		cards.forEach((card) => {
			const button = createCardButton(doc, card, room, { ambiguous: card.locationCandidates.some((candidate) => candidate.type === "player") });
			markedCard.appendChild(button);
		});
		return markedCard;
	}
	function getPlayerHandPanel(doc) {
		return getPanelContentInner(doc.getElementById("button"));
	}
	function renderPublicZones(room, doc) {
		const publicByZone = room.locationIndex.publicByZone;
		renderCardList(doc, room, "paiduiCards", getPileDisplayCards(publicByZone.get("pile") ?? room.getZone("pile").cards), { unknownCountKnown: room.isPileCountKnown });
		const timestamp = room.getCurrentTimestamp();
		renderCardList(doc, room, "qipaiCards", (publicByZone.get("discard") ?? room.getZone("discard").cards).filter((card) => card.turn === timestamp.turn && card.round === timestamp.round));
		renderCardList(doc, room, "knownCards", room.ambiguousKnownIndex.getPublicFieldCandidateCards(), { ambiguous: true });
	}
	function renderCardList(doc, room, containerId, cards, options = { ambiguous: false }) {
		const container = doc.getElementById(containerId);
		if (!container) return;
		const items = [];
		let i = 0;
		while (i < cards.length) {
			const card = cards[i];
			if (card.isKnown) {
				items.push({
					key: "card:" + card.id,
					signature: getCardRenderKey(card, room, options.ambiguous),
					create: () => createCardButton(doc, card, room, { ambiguous: options.ambiguous })
				});
				i++;
			} else {
				let run = 1;
				while (i + run < cards.length && !cards[i + run].isKnown) run++;
				const count = options.unknownCountKnown === false ? null : run;
				items.push({
					key: "unknown:" + card.entityID,
					signature: String(count),
					create: () => createUnknownButton(doc, count)
				});
				i += run;
			}
		}
		if (options.unknownCountKnown === false && cards.every((card) => card.isKnown)) items.push({
			key: "unknown:unobserved",
			signature: "null",
			create: () => createUnknownButton(doc, null)
		});
		reconcileRenderedItems(container, items);
	}
	function syncSeatOverlayHand(doc, displayID, body) {
		const target = doc.querySelector("#seatUI #s" + displayID);
		if (!target) return;
		reconcileRenderedItems(target, Array.from(body.querySelectorAll(":scope > [data-tracker-render-key]"), (node) => ({
			key: node.getAttribute("data-tracker-render-key"),
			signature: node.getAttribute("data-tracker-render-signature"),
			create: () => cloneRenderedNode(node)
		})));
		checkSeatOverlayOverflow(target);
	}
	function clearSeatOverlayCards(orderBody) {
		invalidateEllipsisOverflow(orderBody);
		orderBody.querySelectorAll(":scope > .shoupai, :scope > .markedCard").forEach((e) => e.remove());
	}
	function cloneRenderedNode(node) {
		const clone = node.cloneNode(true);
		clone.removeAttribute("id");
		clone.querySelectorAll("[id]").forEach((el) => el.removeAttribute("id"));
		return clone;
	}
	function checkSeatOverlayOverflow(orderBody) {
		checkEllipsisOverflow(orderBody);
	}
	var dirtyCardCursors = new WeakMap();
	var forceFullPlayerRenderRooms = new WeakSet();
	function markFullPlayerRender(room) {
		forceFullPlayerRenderRooms.add(room);
	}
	function collectDirtyRenderState(room) {
		const cursor = dirtyCardCursors.get(room);
		const changes = room.dirtyCardLog.consume(cursor ?? {
			...room.dirtyCardLog.cursor,
			seq: 0
		});
		const events = changes.events.filter((event) => !event.statusOnly);
		const overflowed = changes.overflowed;
		const latestSeq = changes.cursor.seq;
		const forcedFullRender = forceFullPlayerRenderRooms.has(room);
		room.counter?.update();
		const queryRevision = room.counter?.revision ?? 0;
		const affectedSeatIDs = new Set();
		events.forEach((event) => {
			collectAffectedSeatsFromDetail(event.detail, affectedSeatIDs);
			collectAffectedSeatsFromCard(event.card, affectedSeatIDs);
		});
		const hasCardChanges = overflowed || changes.statusCards.size > 0;
		const shouldRenderStatistics = room.viewDirty || hasCardChanges;
		const shouldRenderPublicZones = room.viewDirty || overflowed || room.publicViewRevision !== (cursor?.publicRevision ?? 0);
		const querySet = room.counter?.currentQuery && changes.cards.size > 0 ? room.counter.querySet : null;
		const queryCardsChanged = querySet !== null && [...changes.cards].some((card) => querySet.has(card.id));
		const shouldRenderQueryPanel = shouldRenderPublicZones || queryCardsChanged || (cursor ? queryRevision !== cursor.queryRevision : hasCardChanges);
		const shouldRenderAllPlayers = forcedFullRender || overflowed;
		return {
			shouldRenderStatistics,
			shouldRenderPublicZones,
			shouldRenderQueryPanel,
			cursor: {
				...changes.cursor,
				publicRevision: room.publicViewRevision,
				queryRevision
			},
			shouldRenderAllPlayers,
			affectedSeatIDs,
			consumedEventCount: events.length,
			overflowed,
			latestSeq
		};
	}
	function finishDirtyRender(room, renderState, options = {}) {
		dirtyCardCursors.set(room, renderState?.cursor ?? {
			...room.dirtyCardLog.cursor,
			publicRevision: room.publicViewRevision,
			queryRevision: room.counter?.revision ?? 0
		});
		forceFullPlayerRenderRooms.delete(room);
		if (options.deferPlayerRender) markFullPlayerRender(room);
		room.clearViewDirty();
	}
	var keys = [
		"previousResolvedSeat",
		"nextResolvedSeat",
		"previousOwner",
		"nextOwner",
		"seatID",
		"fromSeatID"
	];
	function collectAffectedSeatsFromDetail(detail, affectedSeatIDs) {
		if (!detail) return;
		keys.forEach((key) => addSeat(detail[key], affectedSeatIDs));
		if (Array.isArray(detail.previousSeats)) detail.previousSeats.forEach((seatID) => addSeat(seatID, affectedSeatIDs));
	}
	function collectAffectedSeatsFromCard(card, affectedSeatIDs) {
		addSeat(card.owner, affectedSeatIDs);
		addSeat(card.resolvedSeat, affectedSeatIDs);
		card.seats.forEach((seatID) => addSeat(seatID, affectedSeatIDs));
		card.locationCandidates.forEach((candidate) => {
			if (candidate.type === "player") addSeat(candidate.seatID, affectedSeatIDs);
		});
	}
	function addSeat(value, affectedSeatIDs) {
		if (typeof value !== "number" || !Number.isFinite(value) || value === 255) return;
		affectedSeatIDs.add(value);
	}
	var currentRoom = null;
	var doc = null;
	var rafScheduled$1 = false;
	var seatOverlayLayoutBound = false;
	function mount(room) {
		if (!room) {
			doUnmount();
			return;
		}
		const isNewRoom = currentRoom !== room || !doc;
		if (isNewRoom) {
			doUnmount();
			currentRoom = room;
			doc = document;
			clearRenderedContent(doc);
		}
		if (!currentRoom || !doc) return;
		if (isNewRoom || !currentRoom.isDeckReady) initPlayerHandContainers(doc, currentRoom);
		syncPlayerHandContainers(doc, currentRoom);
		syncTrackerVisibility(doc);
		if (!currentRoom.isDeckReady) return;
		buildCardTypeButtons(currentRoom, doc, setQuery);
		currentRoom.markViewDirty("tracker-view-mount");
		markFullPlayerRender(currentRoom);
		bindSeatOverlayLayout();
		scheduleRender();
	}
	function unmount() {
		doUnmount();
	}
	function doUnmount() {
		if (doc) clearRenderedContent(doc);
		if (seatOverlayLayoutBound) {
			window.removeEventListener("dxc-seat-overlay-layout", handleSeatOverlayLayout);
			seatOverlayLayoutBound = false;
		}
		doc = null;
		currentRoom = null;
		rafScheduled$1 = false;
	}
	function scheduleRender() {
		if (!currentRoom || !doc) return;
		if (rafScheduled$1) return;
		rafScheduled$1 = true;
		requestAnimationFrame(() => {
			rafScheduled$1 = false;
			flushRender();
		});
	}
	function flushRender() {
		if (!currentRoom || !doc) return;
		if (syncPlayerHandContainers(doc, currentRoom)) markFullPlayerRender(currentRoom);
		if (!currentRoom.isDeckReady) return;
		const renderState = collectDirtyRenderState(currentRoom);
		if (!renderState.shouldRenderStatistics && !renderState.shouldRenderPublicZones && !renderState.shouldRenderQueryPanel && !renderState.shouldRenderAllPlayers && renderState.affectedSeatIDs.size === 0) return;
		if (renderState.shouldRenderStatistics) renderStatistics(currentRoom, doc);
		if (renderState.shouldRenderPublicZones) renderPublicZones(currentRoom, doc);
		const shouldRenderPlayerHands = renderState.shouldRenderAllPlayers || renderState.affectedSeatIDs.size > 0;
		const playerOrderResolved = hasResolvedPlayerOrder(currentRoom);
		const players = getPlayersForRender(currentRoom, renderState);
		for (const player of players) renderPlayerHand(doc, player, currentRoom);
		if (renderState.shouldRenderQueryPanel) renderQueryPanel(currentRoom, doc);
		syncTrackerVisibility(doc);
		finishDirtyRender(currentRoom, renderState, { deferPlayerRender: shouldRenderPlayerHands && !playerOrderResolved });
	}
	function setQuery(dimension, key, status) {
		if (!currentRoom?.isDeckReady || !doc) return;
		currentRoom.counter.query(dimension, key, status);
		renderStatistics(currentRoom, doc);
		renderQueryPanel(currentRoom, doc);
	}
	function clearRenderedContent(targetDoc) {
		for (const id of [
			"type1",
			"type2",
			"type3",
			"type4",
			"discardFilters"
		]) targetDoc.getElementById(id)?.replaceChildren();
		getPanelContentInner(targetDoc.getElementById("button"))?.replaceChildren();
		for (const id of [
			"paiduiCards",
			"qipaiCards",
			"knownCards",
			"cardTypeDetail"
		]) targetDoc.getElementById(id)?.replaceChildren();
		targetDoc.querySelectorAll("#seatUI .sorder-body").forEach((element) => {
			if (element instanceof HTMLElement) clearSeatOverlayCards(element);
		});
	}
	function bindSeatOverlayLayout() {
		if (seatOverlayLayoutBound) return;
		seatOverlayLayoutBound = true;
		window.addEventListener("dxc-seat-overlay-layout", handleSeatOverlayLayout);
	}
	function handleSeatOverlayLayout() {
		if (currentRoom) markFullPlayerRender(currentRoom);
		scheduleRender();
	}
	function updateSeatLabel(room, seatID) {
		if (!doc || currentRoom !== room) return;
		const player = room.players.get(seatID);
		if (player) updatePlayerSeatLabel(doc, player, room.game.orderLabels);
	}
	function getPlayersForRender(room, renderState) {
		if (!hasResolvedPlayerOrder(room)) return [];
		if (renderState.shouldRenderAllPlayers) return getOrderedPlayers(room);
		return getOrderedPlayers(room).filter((player) => renderState.affectedSeatIDs.has(player.seatID));
	}
	function getOrderedPlayers(room) {
		return Array.from(room.players.values()).filter((player) => player.isShown).sort((a, b) => {
			return (a.fixedViewId ?? Number.MAX_SAFE_INTEGER) - (b.fixedViewId ?? Number.MAX_SAFE_INTEGER);
		});
	}
	function hasResolvedPlayerOrder(room) {
		if (room.firstID === void 0 || room.firstID === null) return false;
		return Array.from(room.players.values()).every((player) => !player.isShown || Number.isFinite(player.fixedViewId));
	}
	function syncTrackerVisibility(targetDoc) {
		reapplyHiddenTrackerVisibility(targetDoc);
		const content = targetDoc.getElementById("button");
		getPanelContentInner(content);
		content?.style.removeProperty("max-height");
	}
	var trackerView = {
		mount,
		scheduleRender,
		unmount,
		updateSeatLabel
	};
	var readSeatUIs = () => {};
	function setTrackerSeatUIReader(reader) {
		readSeatUIs = reader;
	}
	Game.setLifecycleListener((event) => {
		if (event.type === "beginPlayback") resetGameUIState();
		applyGameStateEffects(Game, event);
	});
	Game.setGeneralChangeListener((player) => {
		tracker.updateTrackerSeatLabel(player.seatID);
	});
	var tracker = new TrackerController({
		view: trackerView,
		gameState: Game,
		getSeatUIs: () => readSeatUIs(),
		logger: trackerLogger
	});
	function clamp(value, min, max) {
		return Math.max(min, Math.min(max, value));
	}
	function bindPointerDrag(handle, { onStart, onMove, onStop }) {
		let activePointerId = null;
		const releasePointer = () => {
			const pointerId = activePointerId;
			activePointerId = null;
			if (pointerId !== null && handle.hasPointerCapture?.(pointerId)) handle.releasePointerCapture?.(pointerId);
		};
		const start = (event) => {
			if (activePointerId !== null || event.isPrimary === false) return;
			if (event.button !== void 0 && event.button !== 0) return;
			if (onStart(event) === false) return;
			activePointerId = event.pointerId ?? 0;
			handle.setPointerCapture?.(activePointerId);
		};
		const move = (event) => {
			if ((event.pointerId ?? 0) !== activePointerId) return;
			onMove(event);
		};
		const stop = (event) => {
			if ((event.pointerId ?? 0) !== activePointerId) return;
			releasePointer();
			onStop(event);
		};
		const listeners = [
			["pointerdown", start],
			["pointermove", move],
			["pointerup", stop],
			["pointercancel", stop],
			["lostpointercapture", stop]
		];
		for (const [type, listener] of listeners) handle.addEventListener(type, listener);
		return () => {
			releasePointer();
			for (const [type, listener] of listeners) handle.removeEventListener(type, listener);
		};
	}
	var boundPenetrationDocs = new WeakSet();
	function addDragHint() {
		var sidebarHint = document.createElement("div");
		sidebarHint.id = "sidebarHint";
		sidebarHint.innerText = "拖到这里变为变为侧边栏，再次拖动取消侧边栏";
		document.body.appendChild(sidebarHint);
	}
	function getLayoutViewportWidth() {
		return document.documentElement.clientWidth || window.innerWidth;
	}
	function initDragElement(globalConfig, globalState, requestWindowResize) {
		bindSorderPenetration();
		const draggable = document.getElementById("header");
		const container = document.getElementById("tracker-shell");
		const sidebarHint = document.getElementById("sidebarHint");
		if (!draggable || !container) return;
		let hasMoved = false;
		let startX = 0;
		let startY = 0;
		let originTranslateX = 0;
		let originTranslateY = 0;
		let baseLeft = 0;
		let baseTop = 0;
		let containerWidth = 230;
		let translateX = 0;
		let translateY = 0;
		let pendingFrame = false;
		let rafId = 0;
		const dockToSidebar = () => {
			if (globalConfig.padding) return;
			if (globalState.closeIframe) document.getElementById("toggle-me")?.click();
			globalConfig.padding = 232;
			requestWindowResize();
			translateX = 0;
			translateY = 0;
			container.style.transform = "translate(0px, 0px)";
		};
		const startDrag = (e) => {
			if (e.target?.closest?.("#toggle-me")) return false;
			const current = readTranslate(container);
			translateX = current.x;
			translateY = current.y;
			originTranslateX = current.x;
			originTranslateY = current.y;
			const rect = container.getBoundingClientRect();
			baseLeft = rect.left - current.x;
			baseTop = rect.top - current.y;
			containerWidth = rect.width || 230;
			hasMoved = false;
			startX = e.clientX ?? 0;
			startY = e.clientY ?? 0;
			draggable.style.cursor = "grabbing";
			container.style.userSelect = "none";
			container.style.willChange = "transform";
		};
		const onDrag = (e) => {
			hasMoved = true;
			if (sidebarHint) sidebarHint.style.display = "flex";
			const clientX = e.clientX ?? startX;
			const clientY = e.clientY ?? startY;
			const viewportWidth = getLayoutViewportWidth();
			translateX = clamp(originTranslateX + (clientX - startX), -baseLeft, viewportWidth - containerWidth - baseLeft);
			translateY = clamp(originTranslateY + (clientY - startY), -baseTop, window.innerHeight - 30 - baseTop);
			if (globalConfig.padding) {
				globalConfig.padding = 0;
				container.style.height = "500px";
				requestWindowResize();
			}
			if (!pendingFrame) {
				pendingFrame = true;
				rafId = requestAnimationFrame(() => {
					pendingFrame = false;
					rafId = 0;
					container.style.transform = `translate(${translateX}px, ${translateY}px)`;
				});
			}
			if (sidebarHint) sidebarHint.style.backgroundColor = viewportWidth - clientX < 25 ? "rgba(55, 40, 32, 1)" : "rgba(55, 40, 32, 0.8)";
		};
		const stopDrag = (e) => {
			if (pendingFrame) {
				if (typeof cancelAnimationFrame === "function") cancelAnimationFrame(rafId);
				pendingFrame = false;
				rafId = 0;
			}
			if (sidebarHint) sidebarHint.style.display = "none";
			draggable.style.cursor = "grab";
			container.style.userSelect = "";
			container.style.willChange = "auto";
			if (e.type !== "pointercancel" && e.type !== "lostpointercapture") {
				const finalClientX = e.clientX ?? startX;
				if (hasMoved && getLayoutViewportWidth() - finalClientX < 25 && draggable.id === "header") {
					dockToSidebar();
					return;
				}
			}
			if (hasMoved) container.style.transform = `translate(${translateX}px, ${translateY}px)`;
		};
		bindPointerDrag(draggable, {
			onStart: startDrag,
			onMove: onDrag,
			onStop: stopDrag
		});
	}
	function bindSorderPenetration() {
		if (boundPenetrationDocs.has(document)) return;
		boundPenetrationDocs.add(document);
		let mousePressed = false;
		document.addEventListener("mousedown", function(e) {
			if (mousePressed) return;
			mousePressed = true;
			document.body.classList.add("mouse-pressed");
			const clickedSorderBody = e.target.closest(".sorder-body");
			if (!clickedSorderBody) return;
			e.preventDefault();
			e.stopImmediatePropagation();
			setTimeout(() => {
				const elementBelow = document.elementFromPoint(e.clientX, e.clientY);
				if (!elementBelow || elementBelow === clickedSorderBody) return;
				elementBelow.dispatchEvent(new MouseEvent("mousedown", {
					bubbles: true,
					cancelable: true,
					clientX: e.clientX,
					clientY: e.clientY,
					button: e.button,
					buttons: e.buttons
				}));
			}, 0);
		}, true);
		const clearMousePressed = () => {
			if (!mousePressed) return;
			mousePressed = false;
			document.body.classList.remove("mouse-pressed");
		};
		document.addEventListener("mouseup", clearMousePressed);
		document.addEventListener("pointerup", clearMousePressed);
		document.addEventListener("pointercancel", clearMousePressed);
		window.addEventListener?.("blur", clearMousePressed);
	}
	function readTranslate(element) {
		const match = element.style.transform?.match(/translate\(\s*([+-]?[\d.]+)(?:px)?\s*,\s*([+-]?[\d.]+)(?:px)?\s*\)/);
		if (!match) return {
			x: 0,
			y: 0
		};
		return {
			x: Number(match[1]) || 0,
			y: Number(match[2]) || 0
		};
	}
	var resizeEvents = new EventTarget();
	var resizeListeners = new Set();
	function subscribeWindowResize(callback) {
		const listener = () => callback();
		if (resizeListeners.size === 0) window.addEventListener("resize", dispatchResize, true);
		resizeListeners.add(listener);
		resizeEvents.addEventListener("resize", listener);
		return () => {
			resizeEvents.removeEventListener("resize", listener);
			if (resizeListeners.delete(listener) && resizeListeners.size === 0) window.removeEventListener("resize", dispatchResize, true);
		};
	}
	function requestWindowResize() {
		window.dispatchEvent(new Event("resize"));
	}
	function dispatchResize() {
		resizeEvents.dispatchEvent(new Event("resize"));
	}
	var windowStates = new Map();
	function bindDraggableDialog(dialog, handle) {
		const state = {};
		bindDrag(dialog, handle, state);
		bindPositionCorrection(dialog, state);
		dialog.addEventListener("close", () => {
			state.cleanupDrag();
			state.cleanupPosition();
			dialog.style.removeProperty("left");
			dialog.style.removeProperty("top");
			dialog.style.removeProperty("right");
			dialog.style.removeProperty("bottom");
		}, { once: true });
	}
	function createDraggableWindow({ id, styleId, styleText, markup, handleSelector }) {
		ensureStyle$1(styleId, `${getShellStyle(id)}${styleText}`);
		const element = document.createElement("section");
		element.id = id;
		element.innerHTML = markup;
		document.body.appendChild(element);
		const state = windowStates.get(id) || {
			lastPosition: null,
			cleanupDrag: null,
			cleanupPosition: null
		};
		windowStates.set(id, state);
		restorePosition(element, state);
		bindDrag(element, element.querySelector(handleSelector), state);
		bindPositionCorrection(element, state);
		return element;
	}
	function destroyDraggableWindow(id) {
		const state = windowStates.get(id);
		state?.cleanupDrag?.();
		state?.cleanupPosition?.();
		document.getElementById(id)?.remove();
	}
	function setDraggableWindowVisible(id, visible) {
		const element = document.getElementById(id);
		if (!element) return;
		element.style.display = visible ? "" : "none";
		const state = windowStates.get(id);
		if (visible && state) correctPosition(element, state);
	}
	function ensureStyle$1(styleId, styleText) {
		if (document.getElementById(styleId)) return;
		const style = document.createElement("style");
		style.id = styleId;
		style.textContent = styleText;
		document.head.appendChild(style);
	}
	function getShellStyle(id) {
		return `
    #${id} {
      position: fixed;
      right: 20px;
      z-index: 10000000020;
      box-sizing: border-box;
      padding: 0 6px 6px;
      color: #f4ead8;
      background: #292724;
      border: 1px solid #7b292d;
      box-shadow: 0 7px 18px rgba(0, 0, 0, 0.42);
      font-family: "Microsoft YaHei", sans-serif;
      user-select: none;
    }
    #${id} * { box-sizing: border-box; }
    #${id} .draggable-window-header {
      height: 22px;
      margin: 0 -6px;
      padding: 0 6px;
      display: flex;
      align-items: center;
      justify-content: space-between;
      background: #7b292d;
      touch-action: none;
      cursor: grab;
    }
    #${id}.is-dragging .draggable-window-header { cursor: grabbing; }
    #${id} .draggable-window-title {
      overflow: hidden;
      font-weight: 700;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
  `;
	}
	function bindDrag(element, handle, state) {
		state.cleanupDrag?.();
		let offsetX = 0;
		let offsetY = 0;
		const move = (event) => {
			state.lastPosition = setPosition(element, event.clientX - offsetX, event.clientY - offsetY);
		};
		const stop = () => {
			element.classList.remove("is-dragging");
		};
		const start = (event) => {
			if (event.target.closest("button")) return false;
			const rect = element.getBoundingClientRect();
			offsetX = event.clientX - rect.left;
			offsetY = event.clientY - rect.top;
			element.classList.add("is-dragging");
		};
		const cleanup = bindPointerDrag(handle, {
			onStart: start,
			onMove: move,
			onStop: stop
		});
		state.cleanupDrag = () => {
			cleanup();
			stop();
			state.cleanupDrag = null;
		};
	}
	function bindPositionCorrection(element, state) {
		state.cleanupPosition?.();
		const correct = () => correctPosition(element, state);
		const observer = new ResizeObserver(correct);
		observer.observe(element, { box: "border-box" });
		const stopWindowResize = subscribeWindowResize(correct);
		correct();
		state.cleanupPosition = () => {
			observer.disconnect();
			stopWindowResize();
			state.cleanupPosition = null;
		};
	}
	function correctPosition(element, state) {
		if (!element.getClientRects().length) return;
		const { left, top } = element.getBoundingClientRect();
		const position = clampPosition(element, left, top);
		if (position.left === left && position.top === top) return;
		state.lastPosition = setPosition(element, position.left, position.top);
	}
	function restorePosition(element, state) {
		if (!state.lastPosition) return;
		state.lastPosition = setPosition(element, state.lastPosition.left, state.lastPosition.top);
	}
	function setPosition(element, left, top) {
		const position = clampPosition(element, left, top);
		element.style.left = `${position.left}px`;
		element.style.top = `${position.top}px`;
		element.style.right = "auto";
		element.style.bottom = "auto";
		return position;
	}
	function clampPosition(element, left, top) {
		return {
			left: Math.min(Math.max(0, getLayoutViewportWidth() - element.offsetWidth), Math.max(0, left)),
			top: Math.min(Math.max(0, window.innerHeight - element.offsetHeight), Math.max(0, top))
		};
	}
	var WINDOW_ID$1 = "pingjian-window";
	var STYLE_ID$2 = "pingjian-style";
	function createWindow$1() {
		return createDraggableWindow({
			id: WINDOW_ID$1,
			styleId: STYLE_ID$2,
			styleText: `
    #${WINDOW_ID$1} {
      top: 60px;
      min-width: 140px;
    }
    #${WINDOW_ID$1} .pingjian-title {
      font-size: 16px;
    }
    #${WINDOW_ID$1} .pingjian-list {
      margin: 4px 0 0;
      padding: 0;
      list-style: none;
      display: flex;
      flex-direction: column;
      gap: 4px;
    }
    #${WINDOW_ID$1} .pingjian-item {
      padding: 3px 6px;
      background: rgba(255, 255, 255, 0.08);
      border: 1px solid rgba(242, 208, 107, 0.2);
      border-radius: 2px;
      font-size: 16px;
      color: #f2d06b;
      white-space: nowrap;
      text-align: center;
    }
  `,
			markup: `
    <header class="draggable-window-header pingjian-header">
      <div class="draggable-window-title pingjian-title">评鉴</div>
    </header>
    <ul class="pingjian-list"></ul>
  `,
			handleSelector: ".pingjian-header"
		});
	}
	function renderPingJianWindow(names) {
		if (!Array.isArray(names) || !names.length) return false;
		const list = (document.getElementById(WINDOW_ID$1) || createWindow$1()).querySelector(".pingjian-list");
		if (!list) return false;
		const items = names.map((name) => {
			const li = document.createElement("li");
			li.className = "pingjian-item";
			li.textContent = name;
			return li;
		});
		list.replaceChildren(...items);
		return true;
	}
	function destroyPingJianWindow() {
		destroyDraggableWindow(WINDOW_ID$1);
	}
	function handleRoleSpellOptRep(msg = {}) {
		const { Datas, SeatID, SpellID, Type } = msg;
		tracker.dispatchSkillProtocolEvent({
			type: "choice",
			message: msg
		});
		switch (SpellID) {
			case 2022:
				Game.setGeneral(SeatID, Datas[0], Datas[1], true);
				break;
			case 3571: break;
			case 3911:
				if (Type !== 82 || SeatID !== Game.myID) break;
				if (Array.isArray(Datas) && Datas.length === 0) {
					destroyPingJianWindow();
					Game.deleteSpellState(3911);
				}
				if (Array.isArray(Datas) && Datas.length > 0) {
					const storedParams = Game.getSpellState(3911);
					if (Array.isArray(storedParams) && storedParams.length > 0) {
						const successCount = Number(Datas[0]) || 0;
						const successData = Datas.slice(1, 1 + successCount * 4);
						const helpCount = Number(storedParams[0]) || 0;
						const helpData = storedParams.slice(1, 1 + helpCount * 4);
						const nextDatas = [
							successCount,
							...successData,
							helpCount,
							...helpData,
							0
						];
						Datas.splice(0, Datas.length, ...nextDatas);
						msg.Datas = Datas;
					}
				}
				break;
			default: break;
		}
	}
	var PEIXIU_DIRECTIONS = {
		1: {
			name: "红桃",
			shortDirection: "左",
			mark: "♥",
			dx: -1,
			dy: 0
		},
		2: {
			name: "方块",
			shortDirection: "上",
			mark: "♦",
			dx: 0,
			dy: -1
		},
		3: {
			name: "黑桃",
			shortDirection: "右",
			mark: "♠",
			dx: 1,
			dy: 0
		},
		4: {
			name: "梅花",
			shortDirection: "下",
			mark: "♣",
			dx: 0,
			dy: 1
		}
	};
	var DIR = PEIXIU_DIRECTIONS;
	var DIRECTIONS = [
		1,
		2,
		3,
		4
	];
	function nums(text) {
		if (Array.isArray(text)) return text.map(Number).filter(Number.isFinite);
		return String(text || "").split(",").map((n) => Number(n.trim())).filter(Number.isFinite);
	}
	function firstField(raw, ...keys) {
		for (const key of keys) if (raw && raw[key] !== void 0 && raw[key] !== null) return raw[key];
	}
	function field$1(raw, lower, upper, fallback = 0) {
		return firstField(raw, lower, upper) ?? fallback;
	}
	function normalizeCell(cell) {
		const n = Number(cell) || 0;
		if (n <= 25) return n;
		const row = Math.floor(n / 10);
		const col = n % 10;
		return row >= 1 && row <= 5 && col >= 1 && col <= 5 ? (row - 1) * 5 + col : n;
	}
	function pos(cell) {
		const n = normalizeCell(cell);
		return {
			row: Math.floor((n - 1) / 5),
			col: (n - 1) % 5
		};
	}
	function cellAt(row, col) {
		if (row < 0 || row >= 5 || col < 0 || col >= 5) return 0;
		return row * 5 + col + 1;
	}
	function validCell(cell) {
		return cell >= 1 && cell <= 25;
	}
	function parseCells(value) {
		return nums(value).map(normalizeCell).filter(validCell);
	}
	function parseSpecialCells(value) {
		return (Array.isArray(value) ? value : String(value || "").split("|").filter(Boolean)).map((item) => {
			if (!Array.isArray(item) && typeof item == "object") return {
				cell: field$1(item, "cell", "CellID"),
				effect: field$1(item, "effect", "EffectID"),
				param1: field$1(item, "param1", "Param1"),
				param2: field$1(item, "param2", "Param2")
			};
			const [cell, effect, param1 = 0, param2 = 0] = nums(item);
			return {
				cell,
				effect,
				param1,
				param2
			};
		});
	}
	function parseRewards(value) {
		return (Array.isArray(value) ? value : String(value || "").split("|").filter(Boolean)).map((item) => {
			if (!Array.isArray(item) && typeof item == "object") {
				const cell = field$1(item, "cell", "CellID");
				return {
					cell: normalizeCell(cell),
					rawCell: Number(cell),
					rewardId: field$1(item, "rewardId", "RewardID")
				};
			}
			const [cell, rewardId] = nums(item);
			return {
				cell: normalizeCell(cell),
				rawCell: Number(cell),
				rewardId
			};
		});
	}
	function parsePeiXiuMap(raw) {
		const cells = new Set(parseCells(firstField(raw, "cell", "Cells", "cells")));
		const specials = new Map();
		parseSpecialCells(firstField(raw, "spcell", "SpecialCells", "specialCells")).forEach((item) => {
			const id = normalizeCell(item.cell);
			if (validCell(id)) specials.set(id, {
				cell: id,
				effect: Number(item.effect) || 0,
				param1: Number(item.param1) || 0,
				param2: Number(item.param2) || 0
			});
		});
		const rewards = parseRewards(firstField(raw, "reward", "RewardCells", "rewardCells"));
		const mapReward = rewards.find((reward) => reward.rawCell === 26) || null;
		const rewardCells = rewards.filter((reward) => reward.rawCell !== 26 && validCell(reward.cell) && cells.has(reward.cell)).map((r) => r.cell);
		return {
			id: firstField(raw, "cellID", "CellID", "id", "mapId") || 0,
			name: raw?.name || "",
			cells,
			start: normalizeCell(firstField(raw, "precell", "PreCell", "start") || 0),
			specials,
			rewards,
			mapReward,
			rewardCells: [...new Set(rewardCells)].sort((a, b) => a - b),
			color: Number(firstField(raw, "color", "Color")) || 0,
			bigMapPos: firstField(raw, "bigMapPos", "bigmappos", "BigMapPos") || ""
		};
	}
	function orderedLineCells(from, dir, cells) {
		const p = pos(from);
		const step = DIR[dir];
		const list = [];
		if (!step) return list;
		for (let i = 1; i <= 4; i += 1) {
			const next = cellAt(p.row + step.dy * i, p.col + step.dx * i);
			if (!next || !cells.has(next)) break;
			list.push(next);
		}
		return list;
	}
	function forcedMove(from, special, map) {
		const dir = DIR[special.param1];
		const steps = Number(special.param2) || 0;
		if (!dir || steps <= 0) return null;
		const start = pos(from);
		const path = [];
		let end = from;
		for (let i = 1; i <= steps; i += 1) {
			const next = cellAt(start.row + dir.dy * i, start.col + dir.dx * i);
			if (!next) break;
			if (!map.cells.has(next)) break;
			path.push(next);
			end = next;
		}
		return {
			dir: special.param1,
			steps,
			path,
			end
		};
	}
	function rewardIndexMap(map) {
		const index = new Map();
		map.rewardCells.forEach((cell, i) => index.set(cell, i));
		return index;
	}
	function collectMask(cells, index) {
		let mask = 0;
		for (const cell of cells) {
			const i = index.get(cell);
			if (i !== void 0) mask |= 1 << i;
		}
		return mask;
	}
	function applySpecials(startPos, index, startMask, map) {
		let current = startPos;
		let mask = startMask;
		const specialMoves = [];
		const seen = new Set();
		while (map.specials.get(current)?.effect === 3 && !seen.has(current)) {
			seen.add(current);
			const special = map.specials.get(current);
			const forced = forcedMove(current, special, map);
			if (!forced || forced.end === current) break;
			mask |= collectMask(forced.path, index);
			specialMoves.push({
				from: current,
				to: forced.end,
				dir: forced.dir,
				steps: forced.steps,
				path: forced.path
			});
			current = forced.end;
		}
		return {
			pos: current,
			mask,
			specialMoves
		};
	}
	function buildTransition(from, dir, map, index) {
		const line = orderedLineCells(from, dir, map.cells);
		if (!line.length) return null;
		const specialResult = applySpecials(line[line.length - 1], index, collectMask(line, index), map);
		return {
			pos: specialResult.pos,
			mask: specialResult.mask,
			step: {
				dir,
				from,
				to: specialResult.pos,
				line,
				specialMoves: specialResult.specialMoves
			}
		};
	}
	function buildTransitionTable(map, index) {
		const table = new Map();
		const positions = new Set(map.cells);
		positions.add(map.start);
		for (const from of positions) {
			const transitions = [];
			for (const dir of DIRECTIONS) {
				const next = buildTransition(from, dir, map, index);
				if (next) transitions.push(next);
			}
			if (transitions.length) table.set(from, transitions);
		}
		return table;
	}
	function betterRoute(state, best) {
		return state.count > best.count || state.count === best.count && state.depth < best.depth;
	}
	function buildSolution(state) {
		const path = [];
		for (let current = state; current?.parent; current = current.parent) path.push(current.step);
		path.reverse();
		return {
			pos: state.pos,
			mask: state.mask,
			path
		};
	}
	function solvePeiXiuMap(raw, options = {}) {
		const map = parsePeiXiuMap(raw);
		const startCell = normalizeCell(options.startCell ?? map.start);
		if (!validCell(startCell) || !map.cells.has(startCell)) throw new RangeError(`裴秀地图起始格无效: ${startCell}`);
		map.start = startCell;
		const index = rewardIndexMap(map);
		const target = map.rewardCells.length ? (1 << map.rewardCells.length) - 1 : 0;
		const collectedCells = Array.isArray(options.collectedCells) ? options.collectedCells.map(normalizeCell) : [];
		const startMask = options.collectStart === false ? collectMask(collectedCells, index) : collectMask([map.start].concat(collectedCells), index);
		const start = {
			pos: map.start,
			mask: startMask,
			count: bitCount(startMask),
			depth: 0,
			parent: null,
			step: null
		};
		const queue = [start];
		const seen = new Set([`${start.pos}:${start.mask}`]);
		const transitions = buildTransitionTable(map, index);
		let best = start;
		for (let head = 0; head < queue.length; head += 1) {
			const state = queue[head];
			if (state.mask === target) return {
				map,
				solution: buildSolution(state),
				complete: true
			};
			if (betterRoute(state, best)) best = state;
			for (const next of transitions.get(state.pos) || []) {
				const mask = state.mask | next.mask;
				const key = `${next.pos}:${mask}`;
				if (seen.has(key)) continue;
				seen.add(key);
				queue.push({
					pos: next.pos,
					mask,
					count: bitCount(mask),
					depth: state.depth + 1,
					parent: state,
					step: {
						...next.step,
						gainedMask: mask & ~state.mask
					}
				});
			}
		}
		return {
			map,
			solution: buildSolution(best),
			complete: false
		};
	}
	function parsePeiXiuRoleData(datas) {
		if (!Array.isArray(datas) || datas.length < 4) return null;
		const mapId = Number(datas[0]);
		const currentCell = normalizeCell(datas[1]);
		const historyCount = Number(datas[2]);
		if (!Number.isInteger(mapId) || !validCell(currentCell) || !Number.isInteger(historyCount) || historyCount < 0) return null;
		const historyCells = datas.slice(3, 3 + historyCount).map(normalizeCell);
		if (historyCells.length !== historyCount || historyCells.some((cell) => !validCell(cell))) return null;
		if (datas[3 + historyCount] !== 0) return null;
		return {
			mapId,
			currentCell,
			historyCount,
			historyCells
		};
	}
	function solvePeiXiuRoleData(raw, datas) {
		const roleData = parsePeiXiuRoleData(datas);
		if (!roleData) return null;
		const map = parsePeiXiuMap(raw);
		if (Number(map.id) !== roleData.mapId || !map.cells.has(roleData.currentCell)) return null;
		return {
			...roleData,
			result: solvePeiXiuMap(raw, {
				startCell: roleData.currentCell,
				collectedCells: roleData.historyCells
			})
		};
	}
	function bitCount(n) {
		let count = 0;
		while (n) {
			n &= n - 1;
			count += 1;
		}
		return count;
	}
	var WINDOW_ID = "peixiu-map-window";
	var STYLE_ID$1 = "peixiu-map-style";
	var CELL_SIZE = 50;
	var SUIT_ORDER = [
		3,
		4,
		1,
		2
	];
	function getRewardInfo(reward, bonuses) {
		if (!reward) return null;
		const config = bonuses?.get(Number(reward.rewardId));
		return {
			id: Number(reward.rewardId),
			name: config?.name || `奖励 ${reward.rewardId}`,
			desc: config?.desc || ""
		};
	}
	function getRouteCells(solution) {
		const cells = new Set();
		for (const step of solution?.path || []) {
			for (const cell of step.line || []) cells.add(cell);
			for (const move of step.specialMoves || []) for (const cell of move.path || []) cells.add(cell);
		}
		return cells;
	}
	function formatRoute(solution, emptyText = "已完成") {
		const path = Array.isArray(solution) ? solution : solution?.path || [];
		if (!path.length) return emptyText;
		return path.map((step) => {
			const direction = typeof step === "number" ? step : step.dir;
			const mark = PEIXIU_DIRECTIONS[direction]?.mark || direction;
			return typeof step === "number" ? mark : `${mark}${step.to}`;
		}).join(" → ");
	}
	function setSuitText(element, text, prefix = "") {
		element.replaceChildren();
		const parts = `${prefix}${text}`.split(/([♥♦])/);
		for (const part of parts) {
			if (!part) continue;
			if (part === "♥" || part === "♦") {
				const suit = document.createElement("span");
				suit.className = "peixiu-red-suit";
				suit.textContent = part;
				element.appendChild(suit);
			} else element.appendChild(document.createTextNode(part));
		}
	}
	function formatSuitCounts(suits) {
		const counts = new Map(SUIT_ORDER.map((direction) => [direction, 0]));
		for (const suit of suits || []) if (counts.has(suit)) counts.set(suit, counts.get(suit) + 1);
		return SUIT_ORDER.map((direction) => `${PEIXIU_DIRECTIONS[direction].mark}${counts.get(direction)}`).join("");
	}
	function formatRequiredSuits(solution) {
		return formatSuitCounts((solution?.path || []).map((step) => step.dir));
	}
	function buildPeiXiuMapViewModel(state, bonuses) {
		const map = state?.result?.map;
		if (!map) return null;
		const rewardsByCell = new Map(map.rewards.filter((reward) => reward.rawCell !== 26).map((reward) => [reward.cell, getRewardInfo(reward, bonuses)]));
		const historyCells = new Set(state.historyCells || []);
		const collectedCells = new Set(historyCells).add(state.currentCell);
		const routeCells = getRouteCells(state.result.solution);
		return {
			width: 264,
			mapName: map.name || `地图 ${map.id}`,
			mapReward: getRewardInfo(map.mapReward, bonuses),
			currentCell: state.currentCell,
			presetRoutes: (state.presetRoutes || []).slice(0, 2).map(formatRoute),
			requiredSuits: formatRequiredSuits(state.result.solution),
			handSuits: Array.isArray(state.handSuitColors) ? formatSuitCounts(state.handSuitColors) : "",
			dynamicRoute: state.result.complete ? formatRoute(state.result.solution) : `无法拿全奖励，当前最优：${formatRoute(state.result.solution, "无可行路线")}`,
			historyCells,
			routeCells,
			cells: [...map.cells].map((id) => ({
				id,
				row: Math.floor((id - 1) / 5) + 1,
				column: (id - 1) % 5 + 1,
				current: id === state.currentCell,
				visited: historyCells.has(id),
				onRoute: routeCells.has(id),
				reward: rewardsByCell.get(id) || null,
				rewardCollected: collectedCells.has(id),
				special: map.specials.get(id) || null
			}))
		};
	}
	function createWindow() {
		return createDraggableWindow({
			id: WINDOW_ID,
			styleId: STYLE_ID$1,
			styleText: `
    #${WINDOW_ID} {
      top: 50px;
      width: 264px;
    }
    #${WINDOW_ID} .peixiu-title {
      font-size: 12px;
    }
    #${WINDOW_ID} .peixiu-fixed-skill {
      min-height: 38px;
      padding: 4px 0;
      overflow: hidden;
      border-bottom: 1px solid #706457;
    }
    #${WINDOW_ID} .peixiu-fixed-skill span {
      overflow: hidden;
      font-size: 12px;
      line-height: 14px;
      white-space: normal;
      display: -webkit-box;
      -webkit-box-orient: vertical;
      -webkit-line-clamp: 2;
    }
    #${WINDOW_ID} .peixiu-presets {
      padding: 2px 0;
      display: grid;
      gap: 1px;
      color: #dce9ef;
      font-size: 16px;
      line-height: 16px;
    }
    #${WINDOW_ID} .peixiu-presets .peixiu-route {
      min-height: 16px;
    }
    #${WINDOW_ID} .peixiu-presets .peixiu-route.is-empty {
      visibility: hidden;
    }
    #${WINDOW_ID} .peixiu-presets .peixiu-route + .peixiu-route {
      margin-top: 2px;
      padding-top: 2px;
      border-top: 1px solid #706457;
    }
    #${WINDOW_ID} .peixiu-dynamic-route {
      min-height: 36px;
      padding: 2px 0;
      color: #9ed4b4;
      font-size: 16px;
      line-height: 16px;
    }
    #${WINDOW_ID} .peixiu-required-suits {
      min-height: 22px;
      padding: 3px 0;
      color: #f2d06b;
      font-size: 16px;
      line-height: 16px;
    }
    #${WINDOW_ID} .peixiu-hand-suits {
      min-height: 22px;
      padding: 3px 0;
      color: #dce9ef;
      font-size: 16px;
      line-height: 16px;
    }
    #${WINDOW_ID} .peixiu-hand-suits.is-empty {
      visibility: hidden;
    }
    #${WINDOW_ID} .peixiu-route {
      overflow: hidden;
      display: -webkit-box;
      white-space: normal;
      -webkit-box-orient: vertical;
      -webkit-line-clamp: 2;
    }
    #${WINDOW_ID} .peixiu-red-suit {
      color: #ff5f5f;
    }
    #${WINDOW_ID} .peixiu-board {
      width: 250px;
      height: 250px;
      margin: 0 auto;
      display: grid;
      grid-template-columns: repeat(5, ${CELL_SIZE}px);
      grid-template-rows: repeat(5, ${CELL_SIZE}px);
      background: rgba(219, 189, 134, 0.95);
      box-shadow: inset 0 0 0 1px #51463b;
    }
    #${WINDOW_ID} .peixiu-cell {
      position: relative;
      width: ${CELL_SIZE}px;
      height: ${CELL_SIZE}px;
      padding: 3px;
      color: #33261d;
      background: rgb(213, 175, 123);
      border: 1px solid rgba(70, 50, 36, 0.46);
      font-size: 12px;
      font-weight: 700;
    }
    #${WINDOW_ID} .peixiu-cell.is-visited { background: #66aa77; }
    #${WINDOW_ID} .peixiu-cell.is-route { box-shadow: inset 0 0 0 2px #3f6f86; }
    #${WINDOW_ID} .peixiu-cell.is-current {
      color: #fff;
      background: #8f3438;
      box-shadow: inset 0 0 0 2px #f2d06b;
    }
    #${WINDOW_ID} .peixiu-cell-number { position: absolute; top: 3px; left: 3px; }
    #${WINDOW_ID} .peixiu-reward-badge {
      position: absolute;
      right: 3px;
      bottom: 3px;
      max-width: 40px;
      padding: 2px;
      overflow: hidden;
      color: #fff8dd;
      background: #2f6652;
      border: 1px solid #d9c477;
      font-size: 12px;
      line-height: 8px;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
    #${WINDOW_ID} .peixiu-reward-badge.is-collected {
      color: #2c2925;
      background: #fff;
      border-color: #8a8177;
    }
    #${WINDOW_ID} .peixiu-special {
      position: absolute;
      top: 50%;
      left: 50%;
      transform: translate(-50%, -50%);
      color: #6f2025;
      font-size: 13px;
    }
  `,
			markup: `
    <header class="draggable-window-header peixiu-header">
      <div class="draggable-window-title peixiu-title"></div>
    </header>
    <div class="peixiu-fixed-skill"></div>
    <div class="peixiu-presets">
      <div class="peixiu-route" data-route="preset-1"></div>
      <div class="peixiu-route" data-route="preset-2"></div>
    </div>
    <div class="peixiu-board"></div>
    <div class="peixiu-required-suits"></div>
    <div class="peixiu-route peixiu-dynamic-route" data-route="dynamic"></div>
    <div class="peixiu-hand-suits"></div>
  `,
			handleSelector: ".peixiu-header"
		});
	}
	function setSkillLine(element, desc) {
		element.replaceChildren();
		const text = document.createElement("span");
		text.textContent = desc || "";
		element.appendChild(text);
	}
	function renderPeiXiuMapWindow(state, bonuses) {
		const model = buildPeiXiuMapViewModel(state, bonuses);
		if (!model) return false;
		const element = document.getElementById(WINDOW_ID) || createWindow();
		element.querySelector(".peixiu-title").textContent = model.mapName;
		[element.querySelector("[data-route=\"preset-1\"]"), element.querySelector("[data-route=\"preset-2\"]")].forEach((routeElement, index) => {
			const route = model.presetRoutes[index] || "";
			setSuitText(routeElement, route);
			routeElement.classList.toggle("is-empty", !route);
		});
		setSuitText(element.querySelector(".peixiu-required-suits"), model.requiredSuits, "需求：");
		setSuitText(element.querySelector("[data-route=\"dynamic\"]"), model.dynamicRoute, "动态：");
		const handSuits = element.querySelector(".peixiu-hand-suits");
		setSuitText(handSuits, model.handSuits, model.handSuits ? "手牌：" : "");
		handSuits.classList.toggle("is-empty", !model.handSuits);
		const fixedSkill = element.querySelector(".peixiu-fixed-skill");
		const fixedSkillDesc = model.mapReward?.desc || "";
		setSkillLine(fixedSkill, fixedSkillDesc);
		const board = element.querySelector(".peixiu-board");
		board.replaceChildren();
		for (const cell of model.cells) {
			const cellElement = document.createElement("div");
			cellElement.className = "peixiu-cell";
			cellElement.style.gridRow = cell.row;
			cellElement.style.gridColumn = cell.column;
			cellElement.classList.toggle("is-visited", cell.visited);
			cellElement.classList.toggle("is-route", cell.onRoute);
			cellElement.classList.toggle("is-current", cell.current);
			const number = document.createElement("span");
			number.className = "peixiu-cell-number";
			number.textContent = cell.id;
			cellElement.appendChild(number);
			if (cell.reward) {
				const badge = document.createElement("span");
				badge.className = "peixiu-reward-badge";
				badge.classList.toggle("is-collected", cell.rewardCollected);
				badge.textContent = cell.reward.name;
				cellElement.appendChild(badge);
				cellElement.addEventListener("mouseenter", () => setSkillLine(fixedSkill, cell.reward.desc));
				cellElement.addEventListener("mouseleave", () => setSkillLine(fixedSkill, fixedSkillDesc));
			}
			if (cell.special?.effect === 3) {
				const special = document.createElement("span");
				special.className = "peixiu-special";
				special.textContent = `${PEIXIU_DIRECTIONS[cell.special.param1]?.shortDirection || cell.special.param1}${cell.special.param2}`;
				cellElement.appendChild(special);
			}
			board.appendChild(cellElement);
		}
		return true;
	}
	function destroyPeiXiuMapWindow() {
		destroyDraggableWindow(WINDOW_ID);
	}
	function setPeiXiuMapWindowVisible(visible) {
		setDraggableWindowVisible(WINDOW_ID, visible);
	}
	function clearElement(element) {
		while (element?.firstChild) element.removeChild(element.firstChild);
	}
	function buttonRes(text, title = "点击复制", encode = true, disable = false) {
		const button = document.createElement("button");
		button.className = "calRes";
		button.title = title;
		button.disabled = disable;
		button.innerText = text;
		button.onclick = () => {
			toClipboard(text, encode);
			button.innerText = "复制成功";
			setTimeout(() => {
				button.textContent = text;
			}, 500);
		};
		return button;
	}
	function getResultContainer() {
		const resDiv = document.getElementById("result");
		if (resDiv) clearElement(resDiv);
		return resDiv;
	}
	function showTextResult(container, text) {
		container.innerHTML = `<span class="textRes">${text}</span>`;
	}
	function normalizeCardNumbers(array) {
		return (array || []).filter((number) => Number.isInteger(number) && number >= 1 && number <= 13).sort((a, b) => a - b);
	}
	function formatCardNumbers(numbers, useAce = true) {
		return numbers.map((number) => n2N(number, useAce)).join("+");
	}
	function countCardNumbers(numbers) {
		const counts = Array(14).fill(0);
		numbers.forEach((number) => {
			counts[0] += 1;
			counts[number] += 1;
		});
		return counts;
	}
	function getCountedNumbersTotal(counts) {
		return counts.reduce((sum, count, number) => sum + count * number, 0);
	}
	function formatNumberCounts(counts) {
		return counts.flatMap((count, number) => number > 0 ? Array(count).fill(n2N(number, false)) : []);
	}
	function isStrictMultisetSubset(subset, superSet) {
		if (subset.length >= superSet.length) return false;
		const counts = new Map();
		superSet.forEach((number) => counts.set(number, (counts.get(number) || 0) + 1));
		return subset.every((number) => {
			const count = counts.get(number) || 0;
			if (count <= 0) return false;
			counts.set(number, count - 1);
			return true;
		});
	}
	function drawChengXiang(array, K) {
		const arr = normalizeCardNumbers(array);
		if (!arr.length) return;
		const results = [];
		function backtrack(temp, start, sum) {
			if (sum > 13) return;
			if (temp.length > 0) {
				const numbers = temp.slice();
				const exact = K && sum === 13 ? temp.length : 0;
				results.push({
					numbers,
					exact
				});
			}
			for (let i = start; i < arr.length; i++) {
				if (i > start && arr[i] === arr[i - 1]) continue;
				if (sum + arr[i] > 13) break;
				temp.push(arr[i]);
				backtrack(temp, i + 1, sum + arr[i]);
				temp.pop();
			}
		}
		backtrack([], 0, 0);
		const resDiv = getResultContainer();
		if (!resDiv) return;
		const fragment = document.createDocumentFragment();
		const visibleResults = results.filter((subset, _, self) => !self.some((superSet) => isStrictMultisetSubset(subset.numbers, superSet.numbers))).sort((a, b) => (b.exact || 0) - (a.exact || 0) || b.numbers.length - a.numbers.length);
		for (const result of visibleResults) {
			const button = buttonRes(formatCardNumbers(result.numbers, false));
			if (K && result.exact) button.classList.add("textRes");
			fragment.appendChild(button);
		}
		resDiv.appendChild(fragment);
	}
	function drawMiZhu(array) {
		const arr = normalizeCardNumbers(array);
		const results = [];
		function backtrack(temp, start, sum) {
			if (sum === 13) {
				results.push(temp.slice());
				return;
			}
			for (let i = start; i < arr.length; i++) {
				if (i > start && arr[i] === arr[i - 1]) continue;
				if (sum + arr[i] > 13) break;
				temp.push(arr[i]);
				backtrack(temp, i + 1, sum + arr[i]);
				temp.pop();
			}
		}
		backtrack([], 0, 0);
		const resDiv = getResultContainer();
		if (!resDiv) return;
		const fragment = document.createDocumentFragment();
		const sortedResults = results.sort((a, b) => b.length - a.length);
		for (let i = 0; i < sortedResults.length && i < 15; i += 1) fragment.appendChild(buttonRes(formatCardNumbers(sortedResults[i], false)));
		if (!fragment.childNodes.length) {
			showTextResult(resDiv, "【资援】无解！");
			return;
		}
		resDiv.appendChild(fragment);
	}
	function getYanJiaoRemain(counts, ...subsets) {
		const remain = counts.slice();
		for (let i = 0; i < remain.length; i += 1) {
			for (const subset of subsets) {
				remain[i] -= subset[i];
				if (remain[i] < 0) return null;
			}
			if (i > 0 && remain[i] >= 2) return null;
		}
		return remain;
	}
	function createYanJiaoButton(left, right) {
		const button = document.createElement("button");
		const spanA = document.createElement("span");
		const spanB = document.createElement("span");
		button.className = "calRes";
		button.title = "点击复制";
		spanA.innerText = formatNumberCounts(left).join("+");
		spanB.innerText = formatNumberCounts(right).join("+");
		button.appendChild(spanA);
		button.insertAdjacentHTML("beforeend", "<span>=</span>");
		button.appendChild(spanB);
		button.onclick = function() {
			toClipboard(button.innerText, true);
		};
		return button;
	}
	function drawYanJiao(array) {
		const counts = countCardNumbers(normalizeCardNumbers(array));
		const half = Math.floor(getCountedNumbersTotal(counts) / 2);
		const subsetsBySum = new Map([[0, [Array(14).fill(0)]]]);
		for (let number = 1; number <= 13; number += 1) {
			const count = counts[number];
			if (count === 0) continue;
			for (const sum of Array.from(subsetsBySum.keys()).sort((a, b) => b - a)) {
				const subsets = subsetsBySum.get(sum);
				for (let n = 1; n <= count; n += 1) {
					const newSum = sum + number * n;
					if (newSum > half) break;
					if (!subsetsBySum.has(newSum)) subsetsBySum.set(newSum, []);
					const targetSubsets = subsetsBySum.get(newSum);
					for (const subset of subsets) {
						const nextSubset = subset.slice();
						nextSubset[0] += n;
						nextSubset[number] += n;
						targetSubsets.push(nextSubset);
					}
				}
			}
		}
		subsetsBySum.delete(0);
		const pairs = new Map();
		for (const sum of Array.from(subsetsBySum.keys()).sort((a, b) => b - a)) {
			const subsets = subsetsBySum.get(sum);
			for (let i = 0; i < subsets.length; i += 1) for (let j = i; j < subsets.length; j += 1) {
				const remain = getYanJiaoRemain(counts, subsets[i], subsets[j]);
				if (!remain) continue;
				const [left, right] = subsets[i][0] <= subsets[j][0] ? [subsets[i], subsets[j]] : [subsets[j], subsets[i]];
				if (!pairs.has(remain[0])) pairs.set(remain[0], []);
				pairs.get(remain[0]).push([
					left,
					right,
					remain
				]);
			}
		}
		const resDiv = getResultContainer();
		if (!resDiv) return;
		const fragment = document.createDocumentFragment();
		let rendered = 0;
		for (const remainCount of Array.from(pairs.keys()).sort((a, b) => a - b)) {
			const pairsByRemain = pairs.get(remainCount).sort((a, b) => a[0][0] - b[0][0]);
			for (const [left, right] of pairsByRemain) {
				fragment.appendChild(createYanJiaoButton(left, right));
				rendered += 1;
				if (rendered >= 5) break;
			}
			if (rendered >= 5) break;
		}
		if (!rendered) {
			showTextResult(resDiv, "【严教】无解！");
			return;
		}
		resDiv.appendChild(fragment);
	}
	var MAX_RENDERED_RESULTS = 15;
	function getYiChengGroups(numbers, length) {
		const groups = [];
		function backtrack(start, selected, sum) {
			if (selected.length === length) {
				groups.push({
					selected: selected.slice(),
					sum
				});
				return;
			}
			for (let i = start; i < numbers.length; i += 1) {
				if (i > start && numbers[i] === numbers[i - 1]) continue;
				selected.push(numbers[i]);
				backtrack(i + 1, selected, sum + numbers[i]);
				selected.pop();
			}
		}
		backtrack(0, [], 0);
		return groups;
	}
	function hasNumberOverlap(left, right) {
		const rightSet = new Set(right);
		return left.some((number) => rightSet.has(number));
	}
	function drawYiCheng(paiduiNumbers, shoupaiNumbers) {
		if (!paiduiNumbers?.length || !shoupaiNumbers?.length) return;
		const resDiv = getResultContainer();
		if (!resDiv) return;
		const paidui = normalizeCardNumbers(paiduiNumbers);
		const shoupai = normalizeCardNumbers(shoupaiNumbers);
		const max = Math.min(paidui.length, shoupai.length);
		const fragment = document.createDocumentFragment();
		let rendered = 0;
		for (let n = 2; n <= max && rendered < MAX_RENDERED_RESULTS; n++) {
			const paiduiGroups = getYiChengGroups(paidui, n);
			const handGroups = getYiChengGroups(shoupai, n);
			for (const handGroup of handGroups) {
				if (rendered >= MAX_RENDERED_RESULTS) break;
				for (const paiduiGroup of paiduiGroups) {
					if (rendered >= MAX_RENDERED_RESULTS) break;
					if (handGroup.sum <= paiduiGroup.sum) continue;
					if (hasNumberOverlap(handGroup.selected, paiduiGroup.selected)) continue;
					if (max >= 3 && !handGroup.selected.some((number, index) => number < paiduiGroup.selected[index])) continue;
					fragment.appendChild(buttonRes(`${formatCardNumbers(handGroup.selected)}→${formatCardNumbers(paiduiGroup.selected)}`, "点击复制", false));
					rendered += 1;
				}
			}
		}
		const shoupaiSet = Array.from(new Set(shoupai));
		const paiduiSet = Array.from(new Set(paidui));
		for (const sp of shoupaiSet) {
			if (rendered >= MAX_RENDERED_RESULTS) break;
			const pd = paiduiSet.filter((n) => n < sp);
			if (!pd.length) continue;
			fragment.appendChild(buttonRes(n2N(sp) + "→" + pd.map((n) => n2N(n)).join("/"), "点击复制", false));
			rendered += 1;
		}
		if (!rendered) {
			showTextResult(resDiv, "【易城】无法交换！");
			return;
		}
		resDiv.appendChild(fragment);
	}
	function drawLastUseCard(cardIDs = [], { spellId, color } = {}) {
		const toBeAdd = document.getElementById("lastUseCard");
		if (!toBeAdd) return;
		const ids = (cardIDs || []).filter((id) => id);
		let card;
		let isRed;
		if (ids.length === 1) {
			card = CardConfig.GetInstance().getCard(ids[0]);
			isRed = card?.color === 1 || card?.color === 2;
		} else {
			card = spellId ? SkillsConfig.GetInstance().getSpell(spellId) : null;
			isRed = color === 1;
		}
		if (!card) return;
		const button = document.createElement("button");
		button.classList.add("shoupai");
		button.classList.toggle("red-card", isRed);
		button.innerHTML = getCardFaceHtml(card);
		clearDirectCards(toBeAdd);
		toBeAdd.appendChild(button);
	}
	function clearDirectCards(element) {
		if (!(element instanceof HTMLElement)) return;
		invalidateEllipsisOverflow(element);
		element.querySelectorAll(":scope > .shoupai, :scope > .markedCard").forEach((e) => e.remove());
	}
	function clearZoneMirrors() {
		document.querySelectorAll("#seatUI .sorder-body").forEach(clearDirectCards);
		document.querySelectorAll("#seatUI .markedCard").forEach((element) => element.remove());
	}
	function refreshZoneMirrorOverflow() {
		document.querySelectorAll(".sorder-body").forEach((orderBody) => {
			checkEllipsisOverflow(orderBody, 40);
		});
	}
	var DEFAULT_USER_DATA = {
		userID: 0,
		nickname: ""
	};
	function createUserModel(initialData = {}) {
		return {
			...DEFAULT_USER_DATA,
			...initialData
		};
	}
	var user = createUserModel();
	var ROUND_ZHAN_FA_SKILL_IDS = new Set([
		13087,
		13088,
		13096,
		13307,
		13308,
		13314,
		13315,
		13316,
		13317
	]);
	var SELF_TURN_ZHAN_FA_SKILL_IDS = new Set([
		13070,
		13071,
		13072,
		13073,
		13074,
		13075
	]);
	function redefine(obj, prop, value) {
		if (typeof obj?.[prop] != "function") return false;
		if (Object.prototype.hasOwnProperty.call(obj, `__${prop}`)) return false;
		Object.defineProperty(obj, `__${prop}`, Object.getOwnPropertyDescriptor(obj, prop));
		Object.defineProperty(obj, prop, {
			...value,
			configurable: true
		});
		return true;
	}
	function ownValue(owner, key) {
		return Object.getOwnPropertyDescriptor(owner, key)?.value;
	}
	function poolModeConfig(poolWindow) {
		for (const key of [
			"modeVO",
			"modeVo",
			"vo",
			"_vo"
		]) {
			const modeVO = poolWindow?.[key];
			if (modeVO != null) return modeVO;
		}
	}
	function findInStage(stage, key) {
		if (!stage) return [];
		if (key in stage) return stage[key];
		let result = stage?._children?.filter(Boolean) || [];
		if (key === "*" && stage?.viewStack?._childUIList?.length) result = stage.viewStack._childUIList;
		else if (key?.endsWith?.("Layer")) {
			const order = [
				"BottomLayer",
				"BackgroundLayer",
				"SceneLayer",
				"AnimationLayer",
				"WindowLayer",
				"TopUILayer",
				"PromptLayer"
			].indexOf(key);
			result = result.filter((layer) => layer.layerOrder == order);
		} else if ((key?.endsWith?.("View") || key?.endsWith?.("Window")) && stage?.viewStack?._childList?.includes(key)) {
			const indexes = stage.viewStack._childList.map((value, index) => value == key ? index : -1).filter((value) => value > -1);
			result = stage.viewStack._childUIList?.filter((value, index) => value && indexes.includes(index));
		} else if (key) result = result.filter((item) => item.name == key || item.sceneName == key || item.constructor?.name == key);
		if (!result?.length) return [];
		return Array.isArray(result) && result.length == 1 ? result[0] : result;
	}
	var classResolvers = {
		SgsText(runtime) {
			return runtime.scene?.topMenu?.timeLabel?.constructor;
		},
		SgsSpriteFilterBtn(runtime) {
			return runtime.scene?.topMenu?.backBtn?.constructor;
		},
		GameEventDispatcher(runtime) {
			return runtime.get("PopUpWindow", null, 0)?.ged;
		},
		WindowManager(runtime) {
			const ged = runtime.class("GameEventDispatcher");
			if (!ged) return void 0;
			return runtime.getCallerFromEvent(ged, "HIDE_WINDOW", "WindowInstanceDict");
		},
		ServerProxy(runtime) {
			return runtime.class("WindowManager")?.proxy;
		},
		SceneManager(runtime) {
			const ged = runtime.class("GameEventDispatcher");
			if (!ged) return void 0;
			return runtime.getCallerFromEvent(ged, "SWITCH_SCENE", "CurrentScene");
		},
		RogueLikePveManager(runtime) {
			const proxy = runtime.class("ServerProxy");
			if (!proxy) return void 0;
			return runtime.getCallerFromEvent(proxy, "decodeRogueLikeDataSync");
		}
	};
	var GameRuntime = class {
		instance = {};
		classes = {};
		needsPlayerNameRefresh = false;
		__RUNTIME__ = null;
		flag = null;
		limit = 300;
		order = [];
		mark = () => null;
		trace = () => null;
		yanJiao = () => null;
		_powerSloganBlocked = false;
		#poolManager(event, matches) {
			const proxy = (this.classes.WindowManager ?? (this.classes.GameEventDispatcher && this.class("WindowManager")))?.proxy ?? this.classes.ServerProxy;
			return this.eventCallers(proxy, event).find((caller) => typeof caller === "object" && !caller.destroyed && matches(caller));
		}
		shield() {
			return this.#poolManager("decodeShieldGeneralAllData", (value) => typeof value.GetShieldGeneralGameModelNode === "function");
		}
		own() {
			return this.#poolManager("decodeUpGeneralPoolData", (value) => "selfGeneralDict" in value && typeof value.getOwnGeneral === "function");
		}
		getPoolEnvironment() {
			const stage = this.stage;
			if (!stage) return void 0;
			const ged = this.classes.GameEventDispatcher;
			const sceneManager = ged ? this.sceneManager : this.classes.SceneManager;
			const cached = (ged ? this.class("WindowManager") : this.classes.WindowManager) ? this.GetWindow("ModeGeneralPoolWindow") : null;
			const registry = this.indexRegisteredClasses();
			const windows = [];
			for (const { node, visible, name } of this.nodes(stage, registry)) if (visible && (node === cached || name === "ModeGeneralPoolWindow")) windows.push(node);
			const poolWindow = windows.length === 1 ? windows[0] : void 0;
			return {
				stage,
				sceneManager,
				poolWindow,
				modeVO: poolModeConfig(poolWindow),
				shield: this.shield(),
				own: this.own(),
				ambiguous: windows.length > 1
			};
		}
		get stage() {
			return window.Laya?.stage;
		}
		get classMap() {
			return window.Laya?.ClassUtils?._classMap;
		}
		*registeredClasses() {
			const registry = this.classMap;
			if (!registry) return;
			for (const fullName of Object.getOwnPropertyNames(registry)) {
				const definition = ownValue(registry, fullName);
				if (typeof definition !== "function" || !definition.prototype || typeof definition.prototype !== "object") continue;
				yield {
					fullName,
					name: fullName.slice(fullName.lastIndexOf(".") + 1),
					definition
				};
			}
		}
		indexRegisteredClasses() {
			const registry = new Map();
			for (const entry of this.registeredClasses()) {
				const prototype = entry.definition.prototype;
				if (!registry.has(prototype) || entry.fullName.includes(".")) registry.set(prototype, entry);
			}
			return registry;
		}
		*nodes(root = this.stage, registry = this.indexRegisteredClasses()) {
			if (!root) return;
			const stack = [{
				node: root,
				parentVisible: true
			}];
			const seen = new WeakSet();
			for (let entry = stack.pop(); entry; entry = stack.pop()) {
				const { node, parentVisible } = entry;
				if (seen.has(node) || node.destroyed) continue;
				seen.add(node);
				const visible = parentVisible && node.visible !== false && node.alpha !== 0;
				yield {
					node,
					visible,
					name: registry.get(Object.getPrototypeOf(node))?.name
				};
				for (const child of node._children ?? []) if (child) stack.push({
					node: child,
					parentVisible: visible
				});
			}
		}
		eventCallers(emitter, eventName) {
			const handlers = emitter?._events?.[eventName];
			return (Array.isArray(handlers) ? handlers : [handlers]).map((handler) => handler?.caller ?? handler?._caller).filter(Boolean);
		}
		getCallerFromEvent(emitter, eventName, propKey = null) {
			return this.eventCallers(emitter, eventName).find((caller) => !propKey || propKey in caller || caller.constructor && Object.prototype.hasOwnProperty.call(caller.constructor, propKey));
		}
		collectionValues(collection) {
			const seen = new WeakSet();
			while (collection && typeof collection === "object" && !seen.has(collection)) {
				seen.add(collection);
				if (Array.isArray(collection)) return collection;
				if (collection instanceof Map) return [...collection.values()];
				const inner = ownValue(collection, "_maps") ?? ownValue(collection, "_values");
				if (inner == null) return Object.getOwnPropertyNames(collection).filter((key) => /^\d+$/.test(key)).map((key) => ownValue(collection, key));
				collection = inner;
			}
			return [];
		}
		reset() {
			this.flag = null;
			this.order = [];
		}
		init() {
			wait(() => this.ged, 10, 500, { immediate: true }).then((ged) => {
				if (!ged) {
					console.warn("[GameRuntime] 等待场景事件派发器超时");
					return;
				}
				ged.on("EXECUTE_SWITCH_SCENE", this, this.onSwitchScene);
			}).catch((error) => {
				console.error("[GameRuntime] 场景事件监听注册失败:", error);
			});
			return true;
		}
		onSwitchScene() {
			window.dispatchEvent(new Event("dxc-switch-scene"));
			this.needsPlayerNameRefresh = this.isGameScene;
			this.refreshPlayerNames();
		}
		refreshPlayerNames() {
			if (!this.needsPlayerNameRefresh || !this.isGameScene) return;
			if (!Game.isGameStart || !globalConfig.showNameSwitch) return;
			if (!Game.needShowName && !Game.isHuaiJiu) return;
			this.needsPlayerNameRefresh = false;
			if (Game.needShowName) this.showName();
			if (Game.isHuaiJiu) this.botName();
		}
		class(name, anew = false, value = void 0) {
			if (!anew && this.classes[name]) return this.classes[name];
			const resolver = Object.prototype.hasOwnProperty.call(classResolvers, name) ? classResolvers[name] : void 0;
			const resolved = typeof value == "function" ? value() : value || resolver?.(this);
			if (resolved) this.classes[name] = resolved;
			return this.classes[name];
		}
		get(name, args, dt = false, callback) {
			if (name in this.classes) return this.class(name) ? new this.classes[name](args) : void 0;
			if (!window.Laya?.ClassUtils?.getInstance) return void 0;
			if (!this.instance[name]) {
				this.del(name);
				const instance = window.Laya.ClassUtils.getInstance(name, args);
				if (instance?.protoName != "Protocol" && typeof instance?.Init == "function" && args !== null) try {
					instance.Init();
				} catch (error) {
					console.error(`Laya instance ${name} Init() error!\n` + error.stack);
				}
				this.instance[name] = instance;
			}
			if (this.instance[name]?.timeoutId) clearTimeout(this.instance[name].timeoutId);
			if (typeof callback === "function") callback(this.instance[name]);
			if (dt !== false) this.del(name, dt);
			return this.instance[name];
		}
		del(name, time = true) {
			const item = this.instance[name];
			if (!item || time === false || time === null) return;
			if (item.timeoutId) {
				clearTimeout(item.timeoutId);
				delete item.timeoutId;
			}
			const delNow = () => {
				if (!this.instance[name]) return;
				try {
					if (!this.instance[name].parent) if (typeof this.instance[name].Close == "function") this.instance[name].Close();
					else this.instance[name].destroy?.();
				} catch (error) {
					console.error("Laya instance " + name + " delete error!" + error);
				}
				delete this.instance[name];
			};
			if (time === true) delNow();
			else item.timeoutId = setTimeout(delNow, time);
		}
		find(...keys) {
			const isPlainObject = (obj) => Object.prototype.toString.call(obj) === "[object Object]";
			const start = isPlainObject(keys[0]) ? keys.shift() : this.stage;
			const result = keys.reduce((acc, key) => {
				if (!(acc instanceof Object)) return [];
				if (Array.isArray(acc)) {
					if (!acc.length) return [];
					if (Array.isArray(key)) return acc.flatMap((item) => key.flatMap((itemKey) => findInStage(item, itemKey)));
					return acc.flatMap((item) => findInStage(item, key));
				}
				if (Array.isArray(key)) return key.flatMap((itemKey) => findInStage(acc, itemKey));
				return findInStage(acc, key);
			}, start);
			return result?.length == 0 ? null : result;
		}
		get ged() {
			return this.class("GameEventDispatcher");
		}
		get scene() {
			return this.sceneManager?.CurrentScene || this.find("SceneLayer", null);
		}
		get sceneManager() {
			return this.class("SceneManager");
		}
		get gamescene() {
			return this.isGameScene ? this.scene : null;
		}
		get isGameScene() {
			return Boolean(this.sceneManager?.IsGameScene);
		}
		ShowWindow(name) {
			const GameEventDispatcher = this.ged;
			if (!GameEventDispatcher) return;
			GameEventDispatcher.N?.(name);
		}
		GetWindow(name) {
			const manager = this.class("WindowManager");
			if (!manager) return null;
			const cachedWindow = (manager?.WindowInstanceDict)?.get(name);
			if (cachedWindow) return cachedWindow;
			const foundWindow = this.find("WindowLayer", name);
			if (Array.isArray(foundWindow)) return foundWindow.find(Boolean) ?? null;
			return foundWindow ?? null;
		}
		async showName() {
			const seatUIs = await wait(() => this.gamescene?.seatContainer?.seatUIs);
			if (!seatUIs) return;
			seatUIs.forEach(({ seat, otherTopManager }) => {
				if (seat?.playerInfo?.ClientId >= 4e9 || !otherTopManager) return;
				otherTopManager.createPlayerNameBg();
				otherTopManager.createPlayerName();
				otherTopManager.UpdatePlayerName(seat.playerInfo);
				otherTopManager.SetPlayNameVisible(true);
				otherTopManager.layout();
			});
		}
		async botName() {
			const seatUIs = await wait(() => this.gamescene?.seatContainer?.seatUIs);
			if (!seatUIs) return;
			seatUIs.forEach(({ seat, otherTopManager }) => {
				if (seat?.playerInfo?.ClientId < 4e9 || !otherTopManager) return;
				const name = "AI-" + (seat.playerInfo?.ShowName ?? "");
				otherTopManager.playerNameTxt.text = name;
				otherTopManager.layout();
			});
		}
		blockPowerSlogan() {
			if (this._powerSloganBlocked) return true;
			const seatList = this.scene?.seatListView?.seatList;
			if (!Array.isArray(seatList) || !seatList.length) return false;
			const proto = seatList.find((seat) => seat?.__proto__ && typeof seat.__proto__.showPowerSlogan == "function")?.__proto__;
			if (!proto) return false;
			redefine(proto, "showPowerSlogan", { value() {} });
			if (!proto.__showPowerSlogan) return false;
			this._powerSloganBlocked = true;
			return true;
		}
		zhanfaMap = new Map();
		ZHANFA = new Set([
			13027,
			13028,
			13029,
			13039,
			13040,
			13041,
			13087,
			13088,
			13089,
			13184,
			13185,
			13293,
			13294,
			13033,
			13034,
			13035,
			13070,
			13071,
			13072,
			13073,
			13074,
			13075,
			13091,
			13098,
			13314,
			13315,
			13316,
			13317
		]);
		shaCounter() {
			if (!Game.isShanHeTu && !Game.isRoguelike1v1) return;
			const value = Game.getSpellState("三板斧") % 3;
			for (const id of [
				13033,
				13034,
				13035
			]) {
				const zhanfa = this.zhanfaMap.get(id);
				if (zhanfa) zhanfa.Value = value;
			}
		}
		useCounter() {
			if (!Game.isShanHeTu && !Game.isRoguelike1v1) return;
			const value = Game.getSpellState("手到擒来");
			for (const id of [
				13070,
				13071,
				13072
			]) {
				const zhanfa = this.zhanfaMap.get(id);
				if (zhanfa) zhanfa.Value = value;
			}
		}
		drawCounter() {
			if (!Game.isShanHeTu && !Game.isRoguelike1v1) return;
			const count = Game.getSpellState("神龙摆尾");
			const times = Game.getSpellState("多多益善");
			const shenlong1 = this.zhanfaMap.get(13091);
			if (shenlong1) shenlong1.Value = count % 9;
			const shenlong2 = this.zhanfaMap.get(13098);
			if (shenlong2) shenlong2.Value = count % 6;
			for (const id of [
				13073,
				13074,
				13075
			]) {
				const zhanfa = this.zhanfaMap.get(id);
				if (zhanfa) zhanfa.Value = times;
			}
		}
		zhanfaCounter(skillId) {
			const zhanfa = this.zhanfaMap.get(skillId);
			if (!zhanfa) return;
			if (zhanfa.n === void 0) zhanfa.n = 0;
			zhanfa.Value = ++zhanfa.n;
		}
		zhanfaRegister() {
			this.gamescene?.SelfSeatUi?.zhanFaItems?.forEach((ui) => {
				if (this.ZHANFA.has(ui.SkillId)) this.zhanfaMap.set(ui.SkillId, ui);
			});
		}
		zhanfaReset() {
			for (const [_, ui] of this.zhanfaMap) if (ui?.n !== void 0) ui.Value = ui.n = 0;
		}
		resetRoundZhanFa(previousSeatID) {
			for (const [skillId, ui] of this.zhanfaMap) {
				if (ui?.n !== void 0 && ROUND_ZHAN_FA_SKILL_IDS.has(skillId)) ui.Value = ui.n = 0;
				if (previousSeatID === Game.myID && SELF_TURN_ZHAN_FA_SKILL_IDS.has(skillId)) ui.Value = 0;
			}
		}
	};
	var laya = new GameRuntime();
	function getCardNumbers(ids) {
		const config = CardConfig.GetInstance();
		return ids.map((id) => config.getCardNumber(id));
	}
	function handleRoleOptTargetNtf(msg) {
		const { SpellID, Param, Params, SeatID, SrcSeatID, targetSeatID, Type } = msg;
		tracker.dispatchSkillProtocolEvent({
			type: "targetNotice",
			message: msg
		});
		switch (SpellID) {
			case 945:
				if (Param == 0 && Params?.length > 0) drawYanJiao(getCardNumbers(Params));
				break;
			case 3440:
				if (Param == 0 && Params?.length > 0 && Game.myID !== void 0 && Game.myID === SeatID) {
					if (Type == 28) drawYiCheng(getCardNumbers(Params), getCardNumbers(tracker.getTrackedPlayerHandCardIDs(SeatID)));
				}
				break;
			case 11003: break;
			case 3266: break;
			case 3571: break;
			case 7010:
			case 7011: break;
			case 2900:
				if (Type == 28) Game.setGeneral(targetSeatID, Params[2], Params[1], true);
				break;
			case 4021:
				if (Type == 78) {
					destroyPeiXiuMapWindow();
					Game.deleteSpellState(4022);
				}
				break;
			case 3641:
				if (Type == 67 && SeatID !== Game.myID) wait(() => laya.GetWindow("TianShuWindow")).then((win) => win.Close?.()).catch((err) => {
					console.error(err);
				});
				break;
			case 441:
			case 3492: {
				if (SrcSeatID === void 0 || targetSeatID !== 255) break;
				const cardIDs = Game.getSpellState(SpellID);
				Game.deleteSpellState(SpellID);
				if (SrcSeatID !== Game.myID) break;
				if (!Array.isArray(cardIDs) || !cardIDs.length) break;
				drawChengXiang(getCardNumbers(cardIDs), SpellID == 3492);
				break;
			}
			case 3911: {
				if (Type !== 28 || SrcSeatID === void 0 || SrcSeatID !== Game.myID) break;
				if (!Array.isArray(Params) || Params.length < 5) break;
				const count = Number(Params[0]) || 0;
				if (count <= 0) break;
				const validParams = Params.slice(1, 1 + count * 4);
				const pingJianDic = SpellExtendConfig.GetInstance().PingJianDic;
				const entries = [];
				for (let i = 0; i < validParams.length; i += 4) {
					const group = validParams.slice(i, i + 4);
					if (group.length < 4) break;
					const zhangongId = group[2];
					if (!zhangongId) continue;
					const pj = pingJianDic.get(Number(zhangongId));
					if (pj?.name) {
						const startPos = Number(group[0]);
						if (Number.isInteger(startPos) && startPos >= 0 && startPos < 36) {
							const row = Math.floor(startPos / 6) + 1;
							const col = startPos % 6 + 1;
							entries.push({
								startPos,
								text: `${pj.name} (${row}行${col}列)`
							});
						} else entries.push({
							startPos: Infinity,
							text: pj.name
						});
					}
				}
				if (entries.length > 0) {
					entries.sort((a, b) => a.startPos - b.startPos);
					renderPingJianWindow(entries.map((entry) => entry.text));
				}
				Game.setSpellState(3911, [count, ...validParams]);
				break;
			}
			default: break;
		}
	}
	var excludeNames = new Set([
		"乐",
		"兵",
		"闪电"
	]);
	var shaNames = new Set([
		"杀",
		"火杀",
		"雷杀",
		"冰杀"
	]);
	function updateQuanDaoDisplay(context) {
		const { game, patched } = context;
		if (!((patched.FromZone == 5 || patched.ToZone == 5) && (patched.ToID == game.myID || patched.FromID == game.myID))) return;
		let cards = tracker.getTrackedPlayerHandCardIDs(game.myID).slice();
		if (patched.ToZone == 5) cards.push(...patched.CardIDs);
		else if (patched.FromZone == 5) cards = cards.filter((card) => !patched.CardIDs.includes(card));
		cards = cards.filter((id) => id > 0).map((id) => CardConfig.GetInstance().getCard(id)).filter(Boolean);
		const { countType2, countSha } = cards.reduce((acc, card) => {
			if (card.type === 2 && !excludeNames.has(card.name)) acc.countType2++;
			if (shaNames.has(card.name)) acc.countSha++;
			return acc;
		}, {
			countType2: 0,
			countSha: 0
		});
		if (typeof document === "undefined") return;
		const quanDao = document.getElementById("quanDao");
		if (quanDao) quanDao.textContent = `【权道】杀：${countSha} 普通锦囊：${countType2}`;
	}
	function handleGameFlowState(context) {
		const { game, patched } = context;
		if (patched.FromZone == 1 && patched.ToZone == 5 && patched.MoveType == 1) {
			const isFaceUpDraw = patched.CardCount > 0 && patched.CardIDs.filter((id) => id > 0).length == patched.CardCount;
			if (game.isRecord && game.myID === void 0 && isFaceUpDraw) tracker.setTrackerMySeatID(patched.ToID);
			if (game.myID !== void 0 && patched.ToID === game.myID && game.turn > 0) {
				drawCounter(game, patched.CardCount);
				laya.drawCounter();
			}
		}
		updateQuanDaoDisplay(context);
	}
	function handleSpecialZones(context) {
		return { handled: isSpecialZoneMove(context.patched) };
	}
	function handleChengXiang(context) {
		const { patched } = context;
		if (patched.ToZone != 8 || patched.MoveType != 6) return;
		context.game.setSpellState(patched.SpellID, [...patched.CardIDs || []]);
	}
	var spellEffectHandlers = new Map([[441, handleChengXiang], [3492, handleChengXiang]]);
	function applySpellEffect(context) {
		const handler = spellEffectHandlers.get(context.patched.SpellID);
		if (!handler) return false;
		handler(context);
		return true;
	}
	function handleMoveCard(msg) {
		const raw = Object.freeze({
			CardCount: msg.CardCount,
			CardIDs: Object.freeze([...msg.CardIDs]),
			FromID: msg.FromID,
			FromZone: msg.FromZone,
			FromZoneParam: msg.FromZoneParam,
			FromPosition: msg.FromPosition,
			ToID: msg.ToID,
			ToZone: msg.ToZone,
			ToZoneParam: msg.ToZoneParam,
			ToPosition: msg.ToPosition,
			MoveType: msg.MoveType,
			SpellID: msg.SpellID,
			SrcSeatID: msg.SrcSeatID,
			Label: msg.Label,
			isSend: msg.isSend
		});
		const patched = {
			...raw,
			CardIDs: raw.CardIDs.slice()
		};
		if (shouldIgnoreTrackerMove(raw)) return;
		const context = {
			raw,
			patched,
			game: Game
		};
		if (!handleSpecialZones(context).handled) {
			handleGameFlowState(context);
			applySpellEffect(context);
		}
		tracker.syncTrackerMove(patched, raw);
	}
	var cityRenderVersion = 0;
	function drawCitiesUI(cities) {
		const renderVersion = ++cityRenderVersion;
		wait(() => {
			if (renderVersion !== cityRenderVersion) return true;
			const rogueScene = laya.find("SceneLayer", "RogueSmallMapScene");
			return rogueScene?.cityView ? rogueScene : void 0;
		}, 10, 500, { immediate: true }).then((rogueScene) => {
			if (renderVersion !== cityRenderVersion) return;
			const cityView = rogueScene?.cityView;
			if (!cityView || cityView.destroyed) return;
			renderCities(cities, cityView);
		}).catch((err) => {
			console.error(err);
		});
	}
	function renderCities(cities, cityView) {
		for (let i = cityView.numChildren - 1; i >= 0; i--) {
			const child = cityView.getChildAt(i);
			if (child.name === "city") child.destroy(true);
		}
		rogueMap.res = [];
		const roguelikeConfig = RoguelikeConfig.GetInstance();
		for (const city of cities) {
			const cityData = roguelikeConfig.getCity(city.id);
			if (!cityData) continue;
			const { x, y } = cityData;
			const cityContainer = new Laya.Sprite();
			cityContainer.pos(x, y - 10);
			cityContainer.zOrder = 999;
			cityContainer.name = "city";
			const rows = [];
			const fight = roguelikeConfig.getFight(city.event);
			if (fight) processFightEvent({
				...fight,
				event: city.event
			}, rows);
			else processChooseEvent(city.event, rows);
			layoutCityContainer(cityContainer, rows);
			rogueMap.res.push({
				id: city.id,
				city: cityContainer
			});
			cityView.addChild(cityContainer);
		}
	}
	var STYLES = {
		TITLE: {
			color: "#f2de9c",
			fontSize: 18,
			bold: false
		},
		GENERAL: {
			normal: "#f2de9c",
			warning: "rgb(240, 65, 85)",
			fontSize: 18
		},
		GET_INFO: {
			color: "#f2de9c",
			fontSize: 16,
			bold: false
		}
	};
	var CITY_LAYOUT = {
		paddingX: 5,
		space: 4,
		minContentWidth: 120,
		dividerHeight: 1,
		backgroundColor: "rgba(59, 58, 39, 0.75)",
		dividerColor: "rgba(255, 255, 255, 0.2)"
	};
	function layoutCityContainer(container, rows) {
		if (rows.length === 0) return;
		const { paddingX, space, minContentWidth, backgroundColor, dividerColor } = CITY_LAYOUT;
		const contentWidth = Math.max(minContentWidth, ...rows.map((row) => row.width));
		const width = contentWidth + paddingX * 2;
		const height = rows.reduce((sum, row) => sum + row.height + (row.text ? 0 : space * 2), 0) + 4;
		container.size(width, height);
		container.graphics.drawRect(0, 0, width, height, backgroundColor);
		let y = 2;
		for (const row of rows) {
			if (row.text) {
				row.text.pos(paddingX + (contentWidth - row.width) / 2, y);
				container.addChild(row.text);
			} else {
				y += space;
				container.graphics.drawRect(paddingX, y, contentWidth, row.height, dividerColor);
				y += space;
			}
			y += row.height;
		}
	}
	function createTextRow(config) {
		const text = new Laya.Text();
		text.text = config.text || "";
		text.color = config.color || "#ffffff";
		text.fontSize = config.fontSize || 16;
		text.bold = config.bold || false;
		text.font = "fzltchjw";
		text.stroke = config.stroke || 2;
		text.strokeColor = config.strokeColor || "#18140f";
		text.typeset();
		return {
			text,
			width: text.textWidth,
			height: text.textHeight
		};
	}
	function createDividerRow() {
		return {
			text: null,
			width: CITY_LAYOUT.minContentWidth,
			height: CITY_LAYOUT.dividerHeight
		};
	}
	function processFightEvent(eventData, rows) {
		eventData.generals.forEach((general) => {
			rows.push(createGeneralRow(general, rogueMap.difficulty, eventData));
		});
		rows.push(createDividerRow());
		rows.push(createTextRow({
			text: eventData.get,
			...STYLES.GET_INFO
		}));
	}
	function processChooseEvent(baseEvent, rows) {
		const roguelikeConfig = RoguelikeConfig.GetInstance();
		const adventure = roguelikeConfig.getAdventure(baseEvent);
		const title = roguelikeConfig.getText(adventure?.chapname);
		rows.push(createTextRow({
			text: title,
			...STYLES.TITLE
		}));
		for (const option of adventure?.options || []) {
			const eventData = roguelikeConfig.getChoice(option.effect);
			if (!eventData) continue;
			rows.push(createDividerRow());
			if (eventData.generals) eventData.generals.forEach((general) => {
				rows.push(createGeneralRow(general, rogueMap.difficulty, eventData));
			});
			const textParts = [];
			if (!eventData.generals && eventData.lost) textParts.push(`${eventData.lost} ${findLostItemByName(eventData.lost)}`);
			if (eventData.get) textParts.push(`${eventData.get}`);
			if (textParts.length > 0) rows.push(createTextRow({
				text: textParts.join("\n"),
				...STYLES.GET_INFO
			}));
		}
	}
	function findLostItemByName(descText) {
		const parts = descText.split(" ");
		if (parts.length !== 2) return null;
		const [_, typeLevel] = parts;
		const typeMap = {
			战法: 2,
			技能: 3
		};
		const levelMap = {
			普通: 1,
			稀有: 2,
			史诗: 3
		};
		const matchedType = Object.keys(typeMap).find((t) => typeLevel.includes(t));
		const matchedLevel = Object.keys(levelMap).find((l) => typeLevel.includes(l));
		if (!matchedType || !matchedLevel) return "";
		const targetType = typeMap[matchedType];
		const targetLevel = levelMap[matchedLevel];
		const roguelikeConfig = RoguelikeConfig.GetInstance();
		for (const itemId of rogueMap.itemId) {
			const item = roguelikeConfig.getPlot(itemId);
			if (item && item.type === targetType && item.level === targetLevel) return item.name;
		}
		return "";
	}
	function createGeneralRow(general, difficulty, eventData) {
		return createTextRow(getGeneralDisplay(general, difficulty, eventData));
	}
	function getGeneralDisplay(general, difficulty, eventData) {
		const [skills, red] = highlightedSkill(general, difficulty);
		const canStart = String(eventData.CanStart || "").split(";").includes(String(difficulty));
		const start = general.start && canStart ? "[先行]" : "";
		return {
			text: `${general.generalname}${start}${red ? " " + skills.join(" ") : ""}`,
			color: red ? STYLES.GENERAL.warning : STYLES.GENERAL.normal,
			fontSize: STYLES.GENERAL.fontSize
		};
	}
	var spellList = [
		"巳蛇",
		"灵动",
		"八门",
		"智迟",
		"持盈",
		"卫主",
		"不死",
		"刚烈",
		"觉醒",
		"悲鸣",
		"断肠",
		"节命",
		"先机",
		"悲鸣",
		"忘魂",
		"雅士",
		"挥泪",
		"不屈",
		"封冻",
		"灵躯",
		"武魂",
		"已蛇",
		"邪徒",
		"魅步",
		"雷击",
		"恢拓",
		"夺炁",
		"恩怨",
		"鸡肋",
		"反击",
		"动荡"
	];
	function highlightedSkill(generalInfo, difficulty) {
		const difficultySpells = [
			generalInfo.getspell,
			generalInfo.getspell_ZD,
			generalInfo.getspell_KN,
			generalInfo.getspell_EM,
			generalInfo.getspell_LY
		];
		const difficultyInfo = RoguelikeConfig.GetInstance().difficultDict.get(String(difficulty));
		const difficultyLevel = Number(difficultyInfo?.bdif) || 1;
		const currentLevelIndex = Math.min(Math.max(difficultyLevel - 1, 0), difficultySpells.length - 1);
		const skills = difficultySpells.slice(0, currentLevelIndex + 1).flatMap((spell) => String(spell || "").split(";")).filter(Boolean).map((spell) => SkillsConfig.GetInstance().getSpellName(spell)).filter((name) => spellList.includes(name));
		return [skills, skills.length > 0];
	}
	function drawRogueBossInfo(boss) {
		const chapter = document.getElementById("rogueBossChapter");
		const detail = document.getElementById("rogueBossDetail");
		const attributes = document.getElementById("rogueBossAttributes");
		if (!chapter || !detail || !attributes) return;
		chapter.textContent = boss?.chapter.cityName ?? "--";
		if (!boss || boss.fight.generals.length === 0) {
			detail.textContent = "暂无 Boss 数据";
			attributes.textContent = "--";
			return;
		}
		const generals = boss.fight.generals;
		detail.textContent = generals.map((general) => getGeneralDisplay(general, rogueMap.difficulty, boss.fight).text).join("、");
		attributes.textContent = generals.map((general) => {
			const { hp, maxhp, card, draw, sha, armor } = general.info;
			return `${generals.length > 1 ? `${general.generalname}：` : ""}血量 ${hp}/${maxhp}，初始牌 ${card}，摸牌 ${draw}，出杀 ${sha}，护甲 ${armor}`;
		}).join("；");
	}
	function drawStore(filteredPairs) {
		var StoreHTML = document.getElementById("storeDetail");
		StoreHTML.innerText = "";
		if (filteredPairs.length == 0) filteredPairs = ["暂无集市数据"];
		for (const sebs of filteredPairs) {
			const span = document.createElement("button");
			span.className = "storeDetail";
			span.innerText = sebs;
			StoreHTML.append(span);
		}
	}
	async function showShanHeTuSponsorPrompt(ProtoObj) {
		if (!ProtoObj?.allData) return;
		const allData = ProtoObj.allData;
		rogueMap.general = allData.gameData?.myGeneral?.uGeneralId ?? 0;
		rogueMap.itemId = allData.gameData?.itemId ?? [];
	}
	async function handleRogueLike(ProtoObj) {
		if (!ProtoObj?.allData) return;
		const allData = ProtoObj.allData;
		const dataMark = ProtoObj.dataMark;
		const shopData = allData.shopData;
		const chapterData = allData.chapterData;
		const generalpool = allData.generalpool;
		if ((dataMark & 16) !== 0) if (!shopData) return req();
		else {
			shopData.bShow = true;
			req(0);
		}
		renderRogueAttrInfo(allData.gameData?.attrInfo);
		if (shopData) {
			const storeItem = [];
			const roguelikeConfig = RoguelikeConfig.GetInstance();
			if (shopData.itemId && roguelikeConfig.shopDict.size) for (const i of shopData.itemId) {
				const plot = roguelikeConfig.getPlot(i);
				if (plot) storeItem.push(plot["name"]);
			}
			drawStore(storeItem);
		}
		if (generalpool?.general_change?.length > 0) addTooltip(`小抄提示：可换将为${generalpool.general_change.map((element) => CharacterConfig.GetInstance().generalDict[element] || `Unknown (${element})`).reverse().join(", ")}`, "acTooltip", 1e4, "green", null, true);
		const seasonData = allData.seasonData;
		const difficulty = seasonData && seasonData.difficulty;
		difficulty && (rogueMap.difficulty = difficulty);
		drawRogueBossInfo(RoguelikeConfig.GetInstance().getChapterBoss(seasonData?.seasonId, chapterData));
		rogueMap.general = allData.gameData?.myGeneral?.uGeneralId ?? 0;
		rogueMap.itemId = allData.gameData?.itemId ?? [];
		if (chapterData?.locations) {
			UI.cities = chapterData.locations.map((l) => ({
				id: l.location,
				event: l.event
			}));
			RoguelikeConfig.GetInstance().levelDict.size && globalConfig.rogueCitySwitch && drawCitiesUI(UI.cities, "");
		}
	}
	var ROGUE_ATTR_LABELS = {
		rep: "声望",
		tro: "战功",
		wis: "智谋",
		mar: "商才",
		loy: "忠诚",
		ass: "权谋",
		cha: "魅力"
	};
	function renderRogueAttrInfo(attrInfo) {
		const container = document.getElementById("rogueAttrInfo");
		if (!container) return;
		for (const badge of container.querySelectorAll("[data-rogue-attr]")) {
			const valueContainer = badge.querySelector(".rogue-attr-value");
			if (!valueContainer) continue;
			const value = Number(attrInfo?.[badge.dataset.rogueAttr]);
			const nextValue = Number.isFinite(value) ? value : 0;
			const currentValue = Number(valueContainer.textContent);
			if (Number.isFinite(currentValue) && currentValue !== nextValue) addTooltip(`${ROGUE_ATTR_LABELS[badge.dataset.rogueAttr] ?? badge.dataset.rogueAttr}值变成了${nextValue}`, "acTooltip", 3e3);
			valueContainer.textContent = nextValue;
		}
	}
	var req = (() => {
		let ok = false;
		return function(dm = 63) {
			if (!dm) return ok = false;
			if (ok) {
				console.warn("req: 已请求过，跳过重复请求, dm=", dm);
				return true;
			}
			ok = true;
			return laya.class("RogueLikePveManager")?.RogueLikeDataReq(dm);
		};
	})();
	function createDeckEdgeOverlay() {
		const deck = document.createElement("div");
		deck.id = "deckEdgeUI";
		deck.className = "sorderContainer deckEdgeUI";
		deck.style.display = "none";
		return deck;
	}
	function resetDeckEdgeOverlay() {
		const deck = document.getElementById("deckEdgeUI");
		if (!deck) return;
		deck.replaceChildren();
		deck.style.display = "none";
	}
	var SEAT_TOP_OFFSET = 6;
	function createSeatOverlay(config) {
		const seatUI = document.createElement("div");
		seatUI.id = "seatUI";
		seatUI.style.position = "absolute";
		seatUI.style.top = "50%";
		seatUI.style.left = "50%";
		seatUI.style.transform = "translate(-50%, -50%)";
		seatUI.style.pointerEvents = "none";
		seatUI.appendChild(createDeckEdgeOverlay());
		const seatSlotFragment = document.createDocumentFragment();
		for (let i = 1; i <= 8; i++) {
			const orderContainer = document.createElement("div");
			orderContainer.className = "sorderContainer";
			orderContainer.id = "or" + i;
			orderContainer.style.display = "none";
			const orderBody = document.createElement("div");
			orderBody.className = "sorder-body";
			orderBody.classList.add("sNo" + i);
			orderBody.id = "s" + i;
			orderContainer.appendChild(orderBody);
			seatSlotFragment.appendChild(orderContainer);
		}
		seatUI.appendChild(seatSlotFragment);
		document.body.appendChild(seatUI);
		setSeatOverlayVisible(config.seatUISwitch);
	}
	function updateSeatOverlay(room) {
		const seats = getSeatUIs(room);
		UI.seatUIs = seats;
		if (!syncSeatOverlayViewport() || room?.firstID === void 0 || seats.length === 0) return false;
		getSeatUiPos(seats, room.seatIDs.length);
		return drawSeatUIs(seats);
	}
	function resetSeatOverlay() {
		UI.seatUIs = [];
		UI.friendGeneral = 0;
		clearZoneMirrors();
		resetDeckEdgeOverlay();
		document.querySelectorAll("#seatUI .sorderContainer:not(.deckEdgeUI)").forEach((container) => {
			container.style.display = "none";
			container.style.visibility = "hidden";
			container.style.removeProperty("top");
			container.style.removeProperty("left");
			container.style.removeProperty("width");
		});
	}
	function setSeatOverlayVisible(visible) {
		const seatUI = document.getElementById("seatUI");
		if (seatUI) seatUI.style.display = visible ? "block" : "none";
	}
	function getSeatUIs(room) {
		if (!room?.seatIDs?.length || room.mySeatID === void 0) return [];
		const { seatIDs, players, mySeatID } = room;
		const startIndex = seatIDs.indexOf(Number(mySeatID));
		if (startIndex < 0) return [];
		return seatIDs.map((_, index) => {
			const seatID = seatIDs[(startIndex + index) % seatIDs.length];
			return {
				seatID,
				fixedViewId: players.get(Number(seatID))?.fixedViewId
			};
		}).filter((seat, index) => index === 0 || players.get(seat.seatID)?.isShown);
	}
	function syncSeatOverlayViewport() {
		const scene = laya.scene;
		const seatUI = document.getElementById("seatUI");
		if (!scene || !seatUI) return false;
		const { width, height } = scene;
		if (!width || !height) return false;
		const transform = Laya.Utils.getTransformRelativeToWindow(scene, 0, 0);
		const dpr = window.devicePixelRatio;
		const app = {
			width: width * transform.scaleX,
			height: height * transform.scaleY
		};
		UI.width = Math.trunc(app.width * dpr);
		UI.height = Math.trunc(app.height * dpr);
		UI.scale = transform.scaleX * dpr;
		UI.centerX = transform.x + app.width / 2;
		UI.centerY = transform.y + app.height / 2;
		seatUI.style.width = `${app.width}px`;
		seatUI.style.height = `${app.height}px`;
		seatUI.style.left = UI.centerX + "px";
		seatUI.style.top = UI.centerY + "px";
		document.documentElement.style.setProperty("--sgs-center-x", `${UI.centerX}px`);
		return true;
	}
	function getSeatUiPos(list, totalSeatCount) {
		const metrics = getSeatLayoutMetrics(totalSeatCount);
		UI.ScaleWidth = metrics.seatWidth;
		UI.ScaleHeight = metrics.seatHeight;
		if (list.length <= 1) return;
		const seatCount = getSeatLayoutCount(list);
		let nextIndex = 1;
		nextIndex = layoutRightSeats(list, nextIndex, seatCount.right, metrics);
		nextIndex = layoutTopSeats(list, nextIndex, seatCount.top, metrics);
		layoutLeftSeats(list, nextIndex, seatCount.left, metrics);
	}
	function getSeatLayoutMetrics(totalSeatCount) {
		const scale = UI.scale;
		return {
			scale,
			dpr: window.devicePixelRatio,
			width: UI.width,
			height: UI.height,
			seatWidth: UI.unscaledWidth * scale,
			seatHeight: UI.unscaledHeight * scale,
			selfSeatHeight: UI.selfSeatUiUnscaledHeight * scale,
			rightBarWidth: UI.rightBarWidth * scale,
			topPadding: (UI.paddingTop + 10) * scale,
			topOffset: (totalSeatCount <= 4 ? SEAT_TOP_OFFSET : 0) * scale
		};
	}
	function getSeatLayoutCount(list) {
		const otherSeatCount = list.length - 1;
		let top = getDefaultTopSeatCount(otherSeatCount);
		let right = otherSeatCount - top >> 1;
		let left = otherSeatCount - right - top;
		if (Game.isDouDiZhu && list.length === 3) {
			const myFixedViewId = list[0]?.fixedViewId;
			if (myFixedViewId === 2) {
				top = 1;
				right = 1;
				left = 0;
			} else if (myFixedViewId === 3) {
				top = 1;
				left = 1;
				right = 0;
			}
		}
		if (Game.isShanHeTu && list.length === 3 && UI.friendGeneral === 1) {
			top = 1;
			left = 1;
			right = 0;
		}
		return {
			top,
			right,
			left
		};
	}
	function getDefaultTopSeatCount(otherSeatCount) {
		if (otherSeatCount < 3) return otherSeatCount;
		if (otherSeatCount === 3) return 1;
		if (otherSeatCount === 4 || otherSeatCount === 6) return 2;
		if (otherSeatCount === 5 || otherSeatCount === 7) return 3;
		return 0;
	}
	function layoutRightSeats(list, startIndex, count, metrics) {
		if (count <= 0) return startIndex;
		const { measuredHeight, gap } = getVerticalSeatLayout(count, metrics);
		const endIndex = startIndex + count;
		const x = metrics.width - metrics.seatWidth - UI.paddingRight * metrics.scale - metrics.rightBarWidth;
		let y = getSideSeatsStartY(measuredHeight, metrics) + measuredHeight;
		UI.verticalGap = gap;
		for (let index = startIndex; index < endIndex; index += 1) {
			y -= metrics.seatHeight;
			setSeatPosition(list[index], "Right", x - 5, y + metrics.seatHeight, metrics);
			y -= gap;
		}
		return endIndex;
	}
	function layoutTopSeats(list, startIndex, count, metrics) {
		if (count <= 0) return startIndex;
		let measuredWidth = metrics.seatWidth * count;
		const gap = (metrics.width - metrics.rightBarWidth - measuredWidth) * .07 >> 0;
		const endIndex = startIndex + count;
		const y = metrics.topPadding + metrics.seatHeight;
		measuredWidth += (count - 1) * gap;
		let x = (metrics.width - measuredWidth - metrics.rightBarWidth) / 2 + measuredWidth + (metrics.width <= 1600 ? UI.paddingLeftTopExtra : 0);
		UI.horizontalGap = gap;
		for (let index = startIndex; index < endIndex; index += 1) {
			x -= metrics.seatWidth;
			setSeatPosition(list[index], "Top", x, y, metrics);
			x -= gap;
		}
		return endIndex;
	}
	function layoutLeftSeats(list, startIndex, count, metrics) {
		if (count <= 0) return startIndex;
		const { measuredHeight, gap } = getVerticalSeatLayout(count, metrics);
		const endIndex = startIndex + count;
		const x = UI.paddingLeft * metrics.scale;
		let y = getSideSeatsStartY(measuredHeight, metrics);
		for (let index = startIndex; index < endIndex; index += 1) {
			setSeatPosition(list[index], "Left", x, y + metrics.seatHeight, metrics);
			y += metrics.seatHeight + gap;
		}
		return endIndex;
	}
	function getVerticalSeatLayout(count, metrics) {
		let measuredHeight = metrics.seatHeight * count;
		const gap = (metrics.height - metrics.selfSeatHeight - measuredHeight) * .25 >> 0;
		measuredHeight += (count - 1) * gap;
		return {
			measuredHeight,
			gap
		};
	}
	function getSideSeatsStartY(measuredHeight, metrics) {
		return (metrics.height - metrics.selfSeatHeight - measuredHeight - UI.paddingTop * metrics.scale - UI.paddingBottom >> 1) + metrics.topPadding + UI.leftRightTop * metrics.scale;
	}
	function setSeatPosition(seatUI, displayLocation, x, y, { dpr, topOffset }) {
		if (!seatUI) return;
		seatUI.DisplayLocation = displayLocation;
		seatUI.posX = Math.trunc(x) / dpr;
		seatUI.posY = Math.trunc(y + topOffset) / dpr;
	}
	function drawSeatUIs(list) {
		const seatUI = document.getElementById("seatUI");
		const seats = list.slice(1);
		if (seats.some((seat) => !hasSeatPosition(seat))) return false;
		const defaultWidth = UI.unscaledWidth + UI.paddingRight;
		const layouts = seats.map((seat) => {
			const displayID = seat.fixedViewId;
			return {
				displayID,
				orderContainer: seatUI.querySelector("#or" + displayID),
				seat
			};
		});
		if (layouts.some(({ orderContainer }) => !orderContainer)) return false;
		const visibleContainers = new Set(layouts.map(({ orderContainer }) => orderContainer));
		for (const container of seatUI.querySelectorAll(".sorderContainer:not(.deckEdgeUI)")) {
			const isShown = visibleContainers.has(container);
			container.style.display = isShown ? "flex" : "none";
			container.style.visibility = isShown && Game.turn > 0 ? "visible" : "hidden";
		}
		for (const { displayID, orderContainer, seat } of layouts) {
			applySeatContainerLayout(orderContainer, seat, defaultWidth);
			ensureSeatOrderBody(orderContainer, displayID).className = `sorder-body sNo${displayID}`;
		}
		window.dispatchEvent(new CustomEvent("dxc-seat-overlay-layout"));
		return true;
	}
	function hasSeatPosition(seat) {
		return Number.isFinite(seat?.posX) && Number.isFinite(seat?.posY) && Number.isFinite(seat?.fixedViewId);
	}
	function applySeatContainerLayout(orderContainer, seat, defaultWidth) {
		orderContainer.style.top = seat.posY + "px";
		orderContainer.style.left = seat.posX + "px";
		orderContainer.style.width = (seat.width || defaultWidth) + "px";
	}
	function ensureSeatOrderBody(orderContainer, displayID) {
		let orderBody = orderContainer.querySelector("#s" + displayID);
		if (!orderBody) {
			orderBody = document.createElement("div");
			orderBody.id = "s" + displayID;
			orderContainer.appendChild(orderBody);
		}
		return orderBody;
	}
	var gameOverFallbackTimer = null;
	var gameOverTask = null;
	var gameOverHandled = false;
	var gameCleanedUp = false;
	function cancelGameOverTask({ resetForNewGame = false } = {}) {
		if (gameOverFallbackTimer !== null) {
			clearTimeout(gameOverFallbackTimer);
			gameOverFallbackTimer = null;
		}
		gameOverTask = null;
		if (resetForNewGame) {
			gameOverHandled = false;
			gameCleanedUp = false;
		}
	}
	function isCurrentGameOverTask(task) {
		return gameOverTask === task;
	}
	async function closeGameOverWindows(task) {
		if (!isCurrentGameOverTask(task)) return;
		for (const windowName of task) await waitAndCloseGameOverWindow(task, windowName);
		if (isCurrentGameOverTask(task)) cancelGameOverTask();
	}
	async function waitAndCloseGameOverWindow(task, windowName) {
		const canClose = () => isCurrentGameOverTask(task) && globalConfig.blockMvpSettlementSwitch;
		if (!canClose()) return;
		try {
			const win = await wait(() => {
				if (!canClose()) return true;
				const win = laya.GetWindow(windowName);
				return win?.visible ? win : null;
			}, 10, 250, { immediate: true });
			if (!canClose() || !win || win === true) return;
			await wait(() => !canClose() || win.destroyed || !win.isShowWait, 5, 250, { immediate: true });
			if (win.destroyed) return;
			if (!canClose() || win.isShowWait) return;
			win.laterClose?.();
		} catch (e) {
			console.warn("[game-over] 关闭结算窗口失败", windowName, e);
		}
	}
	function handleGameOver(data) {
		if (gameOverHandled || Game.isOtherGame(data.game_id)) return;
		if (gameOverTask !== null) {
			finishGameOver(gameOverTask, data);
			return;
		}
		const windowNames = Game.isShanHeTu ? ["GameResultWindow"] : ["GameResultWindow", "GameMvpWindow"];
		const task = new Set(windowNames);
		gameOverTask = task;
		gameOverFallbackTimer = setTimeout(() => finishGameOver(task, data), 1200);
	}
	function finishGameOver(task, data) {
		if (!isCurrentGameOverTask(task) || gameOverHandled) return;
		if (Game.isOtherGame(data.game_id)) {
			cancelGameOverTask();
			return;
		}
		gameOverHandled = true;
		if (gameOverFallbackTimer !== null) {
			clearTimeout(gameOverFallbackTimer);
			gameOverFallbackTimer = null;
		}
		cleanupGame();
		if (!isCurrentGameOverTask(task)) return;
		if (!globalConfig.blockMvpSettlementSwitch) {
			cancelGameOverTask();
			return;
		}
		closeGameOverWindows(task);
	}
	function handleLeaveTable() {
		cleanupGame();
	}
	function cleanupGame() {
		if (gameCleanedUp) return;
		gameCleanedUp = true;
		Game.isPassed = null;
		laya.zhanfaMap.clear();
		Game.end();
		destroyPeiXiuMapWindow();
		destroyPingJianWindow();
		resetSeatOverlay();
		tracker.destroyTrackerRoom();
	}
	function handleGameTurn(msg) {
		const { TurnCnt } = msg;
		if (typeof TurnCnt !== "number") return;
		if (TurnCnt === 1) laya.zhanfaRegister();
		if (TurnCnt > 0) {
			Game.setTurn(TurnCnt);
			laya.zhanfaReset();
		}
		if (TurnCnt === 1) updateSeatOverlay(tracker.getTrackerRoom());
		tracker.scheduleTrackerRender();
	}
	var SeatRoundState = class SeatRoundState {
		static INIT = 0;
		static START = 1;
		static JUDGE = 2;
		static DESKTOP_DEAL = 3;
		static DEAL = 4;
		static DISCARD = 5;
		static OVER = 6;
		static CLEARUP = 7;
		static TURN_OVER = 8;
		static GetRoundStateName(val) {
			switch (val) {
				case SeatRoundState.START: return "开始阶段";
				case SeatRoundState.JUDGE: return "判定阶段";
				case SeatRoundState.DESKTOP_DEAL: return "摸牌阶段";
				case SeatRoundState.DEAL: return "出牌阶段";
				case SeatRoundState.DISCARD: return "弃牌阶段";
				default: return "";
			}
		}
	};
	var ROUND_STATE_FALLBACK_NAMES = {
		[SeatRoundState.INIT]: "回合开始时",
		[SeatRoundState.OVER]: "结束阶段",
		[SeatRoundState.CLEARUP]: "回合结束时",
		[SeatRoundState.TURN_OVER]: "回合结束后"
	};
	function handleGamePhase(msg) {
		const { Round, SeatID } = msg;
		const previousSeatID = Game.currentID;
		Game.enter(Round, SeatID);
		if (Round === SeatRoundState.INIT) {
			laya.resetRoundZhanFa(previousSeatID);
			clearRoundResult();
		}
		updateRoundStateLabel(Round);
		tracker.scheduleTrackerRender();
	}
	function clearRoundResult() {
		if (typeof document === "undefined") return;
		const suitEl = document.getElementById("suit");
		if (suitEl) suitEl.innerText = "";
		const resultEl = document.getElementById("result");
		if (resultEl) resultEl.innerHTML = "";
		const quanDaoEl = document.getElementById("quanDao");
		if (quanDaoEl) quanDaoEl.textContent = "";
	}
	function updateRoundStateLabel(round) {
		const roundStateName = SeatRoundState.GetRoundStateName(round) || ROUND_STATE_FALLBACK_NAMES[round];
		if (!roundStateName) return;
		if (typeof document === "undefined") return;
		const nav = document.getElementById("phrase");
		if (!nav) return;
		const last = getLastDisplayedPhase(nav.innerText);
		if (Game.phase === last) {
			nav.innerText = appendRoundState(nav.innerText, roundStateName, Game.phase);
			return;
		}
		nav.innerText = `${roundStateName} (${Game.phase})`;
	}
	function getLastDisplayedPhase(text) {
		if (!text.endsWith(")")) return void 0;
		const start = text.lastIndexOf("(");
		if (start < 0) return void 0;
		const phaseText = text.slice(start + 1, -1);
		if (!phaseText) return void 0;
		const phase = Number(phaseText);
		return Number.isInteger(phase) ? phase : void 0;
	}
	function appendRoundState(text, roundStateName, phase) {
		const separator = text.lastIndexOf(">");
		const prefix = separator < 0 ? "" : text.slice(0, separator + 1);
		const lastState = separator < 0 ? text : text.slice(separator + 1);
		const phaseStart = lastState.lastIndexOf("(");
		const previousShortName = getShortRoundStateName((phaseStart < 0 ? lastState : lastState.slice(0, phaseStart)).trim());
		const currentShortName = getShortRoundStateName(roundStateName);
		if (!previousShortName) return `${roundStateName} (${phase})`;
		return `${prefix}${previousShortName}>${currentShortName}(${phase})`;
	}
	function getShortRoundStateName(name) {
		let shortName = name;
		if (shortName.startsWith("回合")) shortName = shortName.slice(2);
		if (shortName.endsWith("阶段")) shortName = shortName.slice(0, -2);
		return shortName;
	}
	function getShuangXiongCards(seatID) {
		const player = tracker.getReadyTrackerRoom()?.getPlayer(Number(seatID));
		return (player?.knownHandCards ?? []).concat(player?.equipCards ?? []).filter((card) => card.isKnown === true && card.id > 0);
	}
	function drawShuangXiongTip(msg) {
		if (msg.TriggerSpellData?.[0]?.SpellId != 3269 || msg.TriggerSeatId != Game.myID) return;
		let r = 0;
		let b = 0;
		getShuangXiongCards(msg.TriggerSeatId).forEach((node) => {
			const color = CardConfig.GetInstance().getCardColor(node.id);
			color === 1 || color === 2 ? r++ : (color === 3 || color === 4) && b++;
		});
		document.getElementById("result").innerHTML = "<span class=\"textRes\">【双雄】" + (r > b ? "弃 黑" : r < b ? "弃 红" : "平") + "</span><br><span class=\"textRes\">" + r + "红		" + b + "黑</span>";
	}
	function handleTriggerSpellNew(msg) {
		if (!(msg.TriggerSpellData?.length ? msg.TriggerSpellData : [{}]).length) return;
		drawShuangXiongTip(msg);
	}
	function handleUseSpell(msg) {
		if (msg.isSend !== 0) return;
		const { SeatID, SpellID, CardIDs = [] } = msg;
		tracker.dispatchSkillProtocolEvent({
			type: "useSpell",
			message: msg
		});
		switch (SpellID) {
			case 3090:
				if (SeatID === Game.currentID && msg.EffectIndex === 1) {
					const prev = Game.getSpellState(3090) ?? 0;
					Game.setSpellState(3090, prev + 1);
				}
				break;
			case 2143: {
				const suits = Game.ensureSpellState(2143, () => new Set());
				const instance = CardConfig.GetInstance();
				for (const id of CardIDs) {
					if (id <= 0) continue;
					suits.add(instance.getCard(id).c);
				}
				setSuitRecord(Array.from(suits).join(""));
				break;
			}
			case 3193:
			case 3185:
			case 3138:
			case 3161:
				Game.phase--;
				break;
			case 13027:
			case 13028:
			case 13029:
			case 13039:
			case 13040:
			case 13041:
			case 13087:
			case 13088:
			case 13089:
			case 13184:
			case 13185:
			case 13293:
			case 13294:
			case 13314:
			case 13315:
			case 13316:
			case 13317:
			case 13307:
			case 13308:
				if (SeatID === Game.myID) laya.zhanfaCounter(SpellID);
				break;
			default: break;
		}
	}
	var unsubscribeRenderedMainHandCardIDs = null;
	function getRenderedPeiXiuHandSuitColors() {
		const cardIDs = tracker.getMainHandCardIDs();
		if (cardIDs === null) return null;
		const cardConfig = CardConfig.GetInstance();
		return cardIDs.map((id) => Number(cardConfig.getCardColor(id))).filter((color) => color >= 1 && color <= 4);
	}
	function refreshPeiXiuHandSuitColors() {
		const state = Game.getSpellState(4022);
		if (!state?.usesMainHandMirror || !state.result) return;
		const handSuitColors = getRenderedPeiXiuHandSuitColors();
		if (handSuitColors === null) return;
		if (Array.isArray(state.handSuitColors) && state.handSuitColors.length === handSuitColors.length && state.handSuitColors.every((color, index) => color === handSuitColors[index])) return;
		const nextState = {
			...state,
			handSuitColors
		};
		Game.setSpellState(4022, nextState);
		renderPeiXiuMapWindow(nextState, SpellExtendConfig.GetInstance().PeiXiuBonus);
	}
	function bindPeiXiuHandSuitColorRefresh() {
		if (unsubscribeRenderedMainHandCardIDs) return;
		unsubscribeRenderedMainHandCardIDs = tracker.subscribeMainHandCardIDs(refreshPeiXiuHandSuitColors);
	}
	function handleUpdateRoleDataExNtf(msg) {
		const { Datas, SeatID, DataID } = msg;
		tracker.dispatchSkillProtocolEvent({
			type: "roleData",
			message: msg
		});
		switch (DataID) {
			case 1:
				if (Game.currentID == SeatID && Array.isArray(Datas)) {
					const shaElement = document.getElementById("sha");
					if (shaElement) shaElement.innerText = "剩余：" + Math.max(0, Datas[2] - Datas[1]);
				}
				break;
			case 15:
				if (!Array.isArray(Datas)) break;
				if (SeatID !== void 0 && SeatID == Game.myID) {
					const isSpecial = Datas[3] > 0;
					const generalId = Datas[0];
					const skillCnt = Datas[1];
					const skillIds = (isSpecial ? [...Datas.slice(2, 3), ...Datas.slice(4)] : Datas.slice(2)).slice(0, skillCnt);
					if (generalId === 0 && Game.isShanHeTu) for (const skillId of skillIds) Game.zhanfaSet.add(skillId);
					if (Game.turn >= 1 && (Game.isShanHeTu || Game.isRoguelike1v1)) setTimeout(() => {
						laya.zhanfaRegister();
						laya.drawCounter();
					}, 0);
				}
				break;
			case 16:
				if (!Array.isArray(Datas)) break;
				if (SeatID === void 0 || SeatID !== Game.myID) break;
				if (Game.turn >= 1 && (Game.isShanHeTu || Game.isRoguelike1v1)) setTimeout(() => {
					laya.zhanfaRegister();
				}, 0);
				break;
			case 17:
				if (!Array.isArray(Datas)) break;
				if (SeatID !== void 0 && SeatID == Game.myID && false);
				break;
			case 4022:
				if (Array.isArray(Datas)) {
					const roleData = parsePeiXiuRoleData(Datas);
					if (!roleData) break;
					const spellExtendConfig = SpellExtendConfig.GetInstance();
					const mapConfig = spellExtendConfig.PeiXiuCellDic.get(roleData.mapId);
					const solvedState = mapConfig ? solvePeiXiuRoleData(mapConfig, Datas) : null;
					const presetRoutes = spellExtendConfig.PeiXiuPresetRoutes.get(roleData.mapId) || [];
					const usesMainHandMirror = Game.myID != null && SeatID != null && Number(Game.myID) === Number(SeatID);
					const handSuitColors = usesMainHandMirror ? getRenderedPeiXiuHandSuitColors() : null;
					const state = solvedState ? {
						...solvedState,
						presetRoutes,
						handSuitColors,
						usesMainHandMirror
					} : {
						...roleData,
						result: null,
						presetRoutes,
						handSuitColors,
						usesMainHandMirror
					};
					Game.setSpellState(4022, state);
					if (state.result) {
						renderPeiXiuMapWindow(state, spellExtendConfig.PeiXiuBonus);
						setPeiXiuMapWindowVisible(Boolean(globalConfig.peiXiuMapSwitch));
					}
				}
				break;
			case 7128:
				if (!Array.isArray(Datas)) break;
				if (SeatID === void 0 || SeatID !== Game.myID) break;
				if (Game.isShanHeTu || Game.isRoguelike1v1) setTimeout(() => {
					laya.zhanfaRegister();
				}, 0);
				break;
			default: break;
		}
	}
	function handleUseCard(msg) {
		const { CardID, spellID, useType } = msg;
		const spell = spellID || msg.spellId;
		const cardIDs = CardID ? [CardID] : msg.cardIds || [];
		if ((msg.SeatID ?? msg.castSeatId) !== Game.myID) return;
		if (useType == 1) drawLastUseCard(cardIDs, {
			spellId: spell,
			color: msg.color
		});
		if (useType == 1 && spell) {
			if (spell === 1) {
				shaCounter(Game);
				laya.shaCounter();
			}
			useCounter(Game);
			laya.useCounter();
		}
	}
	function registerGamePlayers(infos) {
		cancelGameOverTask({ resetForNewGame: true });
		resetSeatOverlay();
		tracker.initTrackerRoom();
		tracker.registerTrackerPlayers(infos, user.userID);
	}
	function handleRecordStartGame(msg) {
		if (!user.userID) addTooltip("没有识别到uuid, 主视角数据可能会出错", "acTooltip", 4e3);
		const { seatinfo } = msg.data.protoObj;
		registerGamePlayers(seatinfo);
	}
	var CONTAINER_ID = "xcStatusTips";
	var DEFAULT_DURATION = 4e3;
	var FADE_MS = 200;
	var CONTAINER_STYLE = {
		position: "fixed",
		top: "78px",
		left: "50%",
		transform: "translateX(-50%)",
		zIndex: "2147483646",
		display: "flex",
		flexDirection: "column",
		alignItems: "center",
		gap: "6px",
		pointerEvents: "none"
	};
	var TIP_STYLE = {
		display: "none",
		alignItems: "center",
		justifyContent: "center",
		padding: "10px 24px",
		backgroundColor: "transparent",
		backgroundImage: TOOLTIP_BG,
		backgroundSize: "100% 100%",
		color: "#f2de9c",
		fontSize: "15px",
		fontFamily: "-apple-system, BlinkMacSystemFont, \"Segoe UI\", Tahoma, Arial, sans-serif",
		whiteSpace: "nowrap",
		textShadow: "0 0 4px rgba(0,0,0,0.6)",
		pointerEvents: "auto",
		cursor: "pointer",
		opacity: "0",
		transition: `opacity ${FADE_MS}ms ease`
	};
	var entries = new Map();
	var dirtyKeys = new Set();
	var rafScheduled = false;
	function showStatusTip(key, text, duration = DEFAULT_DURATION) {
		if (!key) return;
		const nextText = text == null ? "" : String(text);
		if (!nextText) {
			hideStatusTip(key);
			return;
		}
		const entry = ensureEntry(key);
		if (!entry) return;
		entry.text = nextText;
		clearTimer(entry, "hideTimer");
		if (duration > 0) entry.hideTimer = setTimeout(() => hideStatusTip(key), duration);
		if (entry.visible && entry.renderedText === nextText) return;
		dirtyKeys.add(key);
		scheduleFlush();
	}
	function hideStatusTip(key) {
		const entry = entries.get(key);
		if (!entry) return;
		clearTimer(entry, "hideTimer");
		dirtyKeys.delete(key);
		if (!entry.visible) return;
		entry.visible = false;
		entry.element.style.opacity = "0";
		clearTimer(entry, "fadeTimer");
		entry.fadeTimer = setTimeout(() => {
			entry.fadeTimer = null;
			if (!entry.visible) entry.element.style.display = "none";
		}, FADE_MS);
	}
	function scheduleFlush() {
		if (rafScheduled) return;
		rafScheduled = true;
		requestAnimationFrame(flush);
	}
	function flush() {
		rafScheduled = false;
		dirtyKeys.forEach((key) => {
			const entry = entries.get(key);
			if (!entry) return;
			if (entry.renderedText !== entry.text) {
				entry.element.textContent = entry.text;
				entry.renderedText = entry.text;
			}
			if (!entry.visible) showEntry(entry);
		});
		dirtyKeys.clear();
	}
	function showEntry(entry) {
		clearTimer(entry, "fadeTimer");
		entry.visible = true;
		entry.element.style.display = "flex";
		requestAnimationFrame(() => {
			if (entry.visible) entry.element.style.opacity = "1";
		});
	}
	function ensureEntry(key) {
		const existing = entries.get(key);
		if (existing) {
			if (!existing.element.isConnected) ensureContainer()?.appendChild(existing.element);
			return existing;
		}
		const container = ensureContainer();
		if (!container) return null;
		const element = document.createElement("div");
		element.className = "ac-status-tip";
		element.dataset.statusTipKey = key;
		Object.assign(element.style, TIP_STYLE);
		element.addEventListener("click", () => hideStatusTip(key));
		container.appendChild(element);
		const entry = {
			element,
			text: "",
			renderedText: "",
			visible: false,
			hideTimer: null,
			fadeTimer: null
		};
		entries.set(key, entry);
		return entry;
	}
	function ensureContainer() {
		if (!document?.body) return null;
		let container = document.getElementById(CONTAINER_ID);
		if (!container) {
			container = document.createElement("div");
			container.id = CONTAINER_ID;
			Object.assign(container.style, CONTAINER_STYLE);
			document.body.appendChild(container);
		}
		return container;
	}
	function clearTimer(entry, field) {
		const timer = entry[field];
		if (timer === null) return;
		clearTimeout(timer);
		entry[field] = null;
	}
	function handleAdWindow() {
		if (!globalConfig.skipAdWindowSwitch) return;
		wait(() => laya.GetWindow("AdPushWindow")).then((win) => win?.Close()).catch((error) => console.error(error));
	}
	function handleKillEffect(msg) {
		if (globalConfig.blockKillEffectSwitch) msg.Type = 0;
	}
	function handleGeneralSkin(msg) {
		if (!Game.isGameStart || !globalConfig.blockSkinStateSwitch) return;
		(msg.GeneralSkinList || []).forEach((GeneralSkin) => {
			if (!GeneralSkin) return;
			if (Game.myGenerals.includes(GeneralSkin.GeneralID)) {
				if (msg.Type !== 0 || !Game.isShenFen) return;
				wait(() => laya.GetWindow("SelectSkinWindow")).then((win) => win?.Close()).catch((error) => console.error(error));
				return;
			}
			GeneralSkin.state = 0;
		});
	}
	function handleUserProfileSkin(msg) {
		if (!globalConfig.blockSkinStateSwitch) return;
		if (msg.ProtoObj?.nickname_usertempid === user.userID) return;
		if (msg.Info) msg.Info.IsUseDySkinShow = false;
	}
	function handleTableInfo() {
		wait(() => laya.blockPowerSlogan()).catch((error) => console.error(error));
	}
	function handlePackageOpened() {
		if (!globalConfig.skipPackageWindowSwitch) return;
		wait(() => laya.GetWindow("GeneralOpenResultWindow")).then((win) => win?.Close()).catch((error) => console.error(error));
	}
	function handleGeneralWishPool(data) {
		const progress = Array.isArray(data?.list) ? data.list[0] : null;
		if (!progress?.ratio) return;
		showStatusTip("wishPool", `心愿武将当前进度: ${progress.ratio / 100}%`);
	}
	function handleSkinWishPool(data) {
		const list = Array.isArray(data?.list) ? data.list : [];
		const progress = list.find((item) => item?.round === list.length);
		if (!progress?.ratio) return;
		showStatusTip("wishPool", `心愿皮肤当前进度: ${progress.ratio / 100}%`);
	}
	var ConfigManager = class ConfigManager {
		configUrl = "https://web.sanguosha.com/220/h5_2/res/config/Config_w.sgs";
		fileNames = [
			"sys_playcard",
			"cha_spell",
			"character",
			"hd_roguelike",
			"cha_spellextend"
		];
		static GetInstance() {
			if (null == this.instance) this.instance = new ConfigManager();
			return this.instance;
		}
		constructor() {
			this.preloadConfigerList = [
				CardConfig.GetInstance(),
				SkillsConfig.GetInstance(),
				CharacterConfig.GetInstance(),
				RoguelikeConfig.GetInstance(),
				SpellExtendConfig.GetInstance()
			];
		}
		async loadAndParseConfigs() {
			const response = await fetch(this.configUrl);
			if (!response.ok) throw new Error(`HTTP error! status: ${response.status}`);
			const zipData = await response.arrayBuffer();
			const zip = await JSZip.loadAsync(zipData);
			const promises = this.preloadConfigerList.map(async (configer) => {
				if (!configer) return;
				const data = await this.loadConfigFile(zip, configer.FileName);
				configer.parse(data);
			});
			await Promise.all(promises);
			console.info("[ConfigManager] Config_w 解析完成");
		}
		async loadConfigFile(zip, fileName) {
			const file = zip.file(fileName + ".sgs");
			if (!file) throw new Error(`File not found in zip: ${fileName}.sgs`);
			const arrayBuffer = await file.async("arraybuffer");
			const decryptedData = CtrUtil.Ctr.Ofb_Dec(arrayBuffer);
			const uint8Array = decryptedData instanceof Uint8Array ? decryptedData : new Uint8Array(decryptedData);
			const decompressedData = new Zlib.Gunzip(uint8Array).decompress();
			const fileData = new TextDecoder().decode(decompressedData);
			return JSON.parse(fileData);
		}
	};
	var tooltipDelegationBound = false;
	var activeTooltipTarget = null;
	var activeTooltipElement = null;
	function getReusableTooltip(owner = document.body) {
		if (!activeTooltipElement) {
			activeTooltipElement = document.createElement("div");
			activeTooltipElement.classList.add("tooltip", "top");
			owner.appendChild(activeTooltipElement);
		} else if (!activeTooltipElement.isConnected || activeTooltipElement.parentElement !== owner) owner.appendChild(activeTooltipElement);
		return activeTooltipElement;
	}
	function hideReusableTooltip() {
		if (!activeTooltipElement) return;
		activeTooltipElement.classList.remove("visible", "dialog-tooltip");
		activeTooltipElement.style.visibility = "hidden";
		activeTooltipElement.style.left = "-9999px";
		activeTooltipElement.style.top = "-9999px";
		activeTooltipTarget = null;
	}
	function prepareTooltip(mark, dialog) {
		const tooltip = getReusableTooltip(dialog || document.body);
		tooltip.className = dialog ? "tooltip top dialog-tooltip" : "tooltip top";
		tooltip.textContent = mark.getAttribute("data-tooltip");
		tooltip.style.maxWidth = "";
		tooltip.style.visibility = "hidden";
		tooltip.style.left = "-9999px";
		tooltip.style.top = "-9999px";
		tooltip.removeAttribute("popover");
		return tooltip;
	}
	function positionTooltip({ tooltip, anchor, dialog }) {
		const rect = anchor.getBoundingClientRect();
		const boundsRect = dialog?.getBoundingClientRect();
		const offset = 8;
		const padding = 4;
		if (dialog && boundsRect) {
			tooltip.style.maxWidth = `${Math.min(200, Math.max(120, boundsRect.width - padding * 2))}px`;
			const left = clamp(rect.left - boundsRect.left + rect.width / 2 - tooltip.offsetWidth / 2, padding, Math.max(padding, boundsRect.width - tooltip.offsetWidth - padding));
			let top = rect.top - boundsRect.top - tooltip.offsetHeight - offset;
			if (top < padding) top = rect.bottom - boundsRect.top + offset;
			top = clamp(top, padding, Math.max(padding, boundsRect.height - tooltip.offsetHeight - padding));
			tooltip.style.left = `${left}px`;
			tooltip.style.top = `${top}px`;
			return;
		}
		const left = clamp(rect.left + rect.width / 2 - tooltip.offsetWidth / 2, offset, Math.max(offset, window.innerWidth - tooltip.offsetWidth - offset));
		let top = rect.top - tooltip.offsetHeight - offset;
		if (top < offset) top = rect.bottom + offset;
		top = clamp(top, offset, Math.max(offset, window.innerHeight - tooltip.offsetHeight - offset));
		tooltip.style.left = `${left}px`;
		tooltip.style.top = `${top}px`;
	}
	function showReusableTooltip(mark) {
		if (!mark?.getAttribute?.("data-tooltip")) return;
		const dialog = mark.closest("dialog[open]");
		const tooltip = prepareTooltip(mark, dialog);
		positionTooltip({
			tooltip,
			anchor: mark.querySelector(".switch") || mark,
			dialog
		});
		tooltip.style.visibility = "";
		tooltip.classList.add("visible");
		activeTooltipTarget = mark;
	}
	function bindDelegatedTooltips() {
		if (tooltipDelegationBound) return;
		tooltipDelegationBound = true;
		document.addEventListener("mouseover", (event) => {
			const mark = event.target?.closest?.(".switch-container, .calRes");
			if (!mark || !mark.getAttribute("data-tooltip") || mark.contains(event.relatedTarget)) return;
			showReusableTooltip(mark);
		});
		document.addEventListener("mouseout", (event) => {
			const mark = event.target?.closest?.(".switch-container, .calRes");
			if (!mark || mark !== activeTooltipTarget || mark.contains(event.relatedTarget)) return;
			hideReusableTooltip();
		});
	}
	function field(object, ...keys) {
		for (const key of keys) try {
			const value = object?.[key];
			if (value != null) return value;
		} catch {}
	}
	function positiveId(value) {
		if (typeof value !== "number" && typeof value !== "string") return;
		if (/^[1-9]\d{0,6}$/.test(String(value))) return Number(value);
	}
	function flag(value) {
		if (value === true || value === 1) return true;
		if (value === false || value === 0) return false;
		return null;
	}
	var queries = new Set([
		"GetShieldGeneralGameModelNode",
		"GetShieldGeneralSChemeNode",
		"GetHasGeneralNumByModeIdAndSection",
		"GetNowOpenGeneralCntById",
		"GetShieldGeneralState",
		"getOwnGeneral",
		"HasGeneral",
		"IsForever",
		"CanUse",
		"CheckIsClosed"
	]);
	var checked = new WeakMap();
	function query(owner, key, args) {
		if (!queries.has(key)) return;
		const fn = field(owner, key);
		if (typeof fn !== "function" || fn.length > args.length) return;
		try {
			if (!checked.has(fn)) {
				const source = Function.prototype.toString.call(fn);
				checked.set(fn, !/(?:Send\w*|Req\w*|fetch|dispatch\w*|openWindow|load\w*)\s*\(|\.\w+\s*(?:=(?!=|>)|\+\+|--)/i.test(source));
			}
			if (!checked.get(fn)) return;
			return Reflect.apply(fn, owner, args);
		} catch {}
	}
	function shadow(owner, key, value) {
		return Object.create(owner, { [key]: { value } });
	}
	async function readPoolFile(file) {
		if (file.size > 256 * 1024) return { error: "文件超过 256 KiB，请选择将池 JSON" };
		try {
			return validatePoolData(JSON.parse(await file.text()));
		} catch {
			return { error: "无法读取将池文件，请检查 JSON 格式" };
		}
	}
	function validatePoolData(data) {
		if (data?.format !== "sgsol-pool/v1" || !Array.isArray(data.enabledIds)) return { error: "请选择 sgsol-pool/v1 将池名单" };
		const { format, mode, section, sourceScheme, enabledIds } = data;
		if (!Number.isSafeInteger(mode) || mode < 1 || !Number.isSafeInteger(section) || section < 0) return { error: "名单缺少有效场次" };
		if (!Number.isSafeInteger(sourceScheme) || sourceScheme < 1) return { error: "名单缺少有效来源方案" };
		if (!enabledIds.length || enabledIds.some((id) => !Number.isInteger(id) || !positiveId(id))) return { error: "名单为空或包含无效武将 ID" };
		if (new Set(enabledIds).size !== enabledIds.length) return { error: "名单包含重复武将 ID" };
		return {
			format,
			mode,
			section,
			sourceScheme,
			enabledIds: [...enabledIds]
		};
	}
	function previewPool(pool, input) {
		if (!pool || pool.error || pool.issues.length) return { error: "请先核实当前将池" };
		const data = validatePoolData(input);
		if (data.error) return data;
		if (data.mode !== pool.mode || data.section !== pool.section) return { error: `名单属于 ${data.mode}/${data.section}，当前为 ${pool.mode}/${pool.section}` };
		const wanted = new Set(data.enabledIds);
		const groups = {
			open: [],
			close: [],
			kept: [],
			fixed: [],
			unowned: [],
			unknown: []
		};
		let unavailable;
		for (const row of pool.rows) {
			const included = wanted.delete(row.id);
			if (!row.permanent) {
				if (included) groups.unowned.push(row.id);
				continue;
			}
			if (row.fixed) {
				groups.fixed.push(row.id);
				continue;
			}
			if (typeof row.closed !== "boolean") return { error: `武将 #${row.id} 开关尚未核实` };
			if (included && row.closed) groups.open.push(row.id);
			else if (!included && !row.closed) groups.close.push(row.id);
			else {
				if (included) groups.kept.push(row.id);
				continue;
			}
			if (!row.usable) unavailable ??= row.id;
		}
		groups.unknown = [...wanted];
		const { open, close, kept } = groups;
		const validCount = data.enabledIds.length - groups.unknown.length;
		const expected = pool.enabled + open.length - close.length;
		let blocked;
		if (!open.length && !close.length) blocked = "当前将池与名单一致，无需修改";
		else if (!open.length && !kept.length) blocked = "名单没有匹配可调整的永久武将，已停止";
		else if (!pool.minimum) blocked = "未取得最低开启人数，无法应用";
		else if (expected < pool.minimum && validCount < pool.minimum) blocked = `本场名单至少需要 ${pool.minimum} 名，还差 ${pool.minimum - validCount} 名`;
		else if (unavailable) blocked = `无法确认武将 #${unavailable} 可操作，已停止`;
		return {
			data,
			groups,
			expected,
			blocked
		};
	}
	function batchMethod(shield) {
		for (let object = shield; object; object = Object.getPrototypeOf(object)) {
			const descriptor = Object.getOwnPropertyDescriptor(object, "SendClientShieldGeneralBatchReq");
			if (!descriptor) continue;
			const fn = descriptor.value;
			if (typeof fn !== "function" || fn.length !== 3) return;
			const source = Function.prototype.toString.call(fn).replace(/\s+/g, "");
			const args = source.match(/^[^(]*\(([\w$]+),([\w$]+),([\w$]+)\)\{/);
			if (args && source.includes("CLIENT_SHIELD_GENERAL_BATCH_OPERATE_REQ") && source.includes(`{scheme_id:${args[1]},general_close_list:${args[2]},general_open_list:${args[3]}}`)) return fn;
			return;
		}
	}
	function sameContext(before, after) {
		return before.stage === after?.stage && before.shield === after?.shield && before.own === after?.own && [
			"mode",
			"section",
			"modeId",
			"bound",
			"target",
			"minimum",
			"schemeArgument"
		].every((key) => before.pool[key] === after.pool?.[key]);
	}
	async function applyPool(before, data, read) {
		let sent = false;
		try {
			const fresh = read();
			if (!sameContext(before, fresh) || JSON.stringify(before.pool.rows) !== JSON.stringify(fresh.pool.rows)) return { error: "场次或将池已变化，请重新预览" };
			const { pool, shield } = fresh;
			const plan = previewPool(pool, data);
			if (plan.error || plan.blocked) return { error: plan.error ?? plan.blocked };
			const send = batchMethod(shield);
			if (!send || ![
				1,
				2,
				3
			].includes(pool.target)) return { error: "无法核实批量接口或目标将池，未提交" };
			if (shield.ShieldGeneralBatchState) return { error: "游戏正在处理其他批量操作，请稍后再试" };
			const { close, open, kept, fixed } = plan.groups;
			const enabled = new Set([
				...open,
				...kept,
				...fixed
			]);
			sent = true;
			const result = send.call(shield, pool.target, close, open);
			if (result === false) return { error: "游戏未接受批量操作，未重发" };
			let rejected = false;
			let pending = Boolean(result?.then);
			if (pending) Promise.resolve(result).then((value) => {
				pending = false;
				rejected = value === false;
			}, () => {
				rejected = true;
			});
			let stable = false;
			let difference = "";
			for (const ms of [
				250,
				400,
				650,
				900,
				1200,
				1600,
				2e3,
				2500
			]) {
				await sleep(ms);
				if (rejected) return { error: "游戏未接受批量操作，未重发" };
				const after = read();
				if (!sameContext(fresh, after)) return { error: "已提交，场次或目标已变化，请重新核对" };
				const current = after.pool;
				if (current.issues.length || pending) {
					stable = false;
					difference = current.issues.join("，");
					continue;
				}
				if (current.rows.length !== pool.rows.length || current.rows.some((row, i) => {
					const old = pool.rows[i];
					return row.id !== old.id || row.permanent !== old.permanent || row.fixed !== old.fixed;
				})) return { error: "已提交，武将名单已变化，请重新核对" };
				const mismatches = current.rows.filter((row) => row.permanent && row.closed !== !enabled.has(row.id));
				const matched = current.enabled === plan.expected && !mismatches.length;
				difference = mismatches.length ? `${mismatches.length} 名开关不符（${mismatches.slice(0, 3).map((row) => "#" + row.id).join("、")}）` : "";
				if (stable && matched) return { verified: after };
				stable = matched;
			}
			return { error: [
				"已提交，尚未确认结果",
				difference,
				"请刷新核对，未自动重发"
			].filter(Boolean).join("。") };
		} catch {
			return { error: sent ? "提交结果未知，请刷新核对。未自动重发" : "重新读取失败，未提交" };
		}
	}
	var storeName = "backups";
	async function transact(mode, operation) {
		let db;
		try {
			db = await new Promise((resolve, reject) => {
				const request = indexedDB.open("dxc-general-pool", 1);
				let blocked = false;
				request.onupgradeneeded = () => {
					request.result.createObjectStore(storeName, {
						keyPath: "id",
						autoIncrement: true
					});
				};
				request.onblocked = () => {
					blocked = true;
					reject();
				};
				request.onerror = () => reject();
				request.onsuccess = () => {
					if (blocked) request.result.close();
					else resolve(request.result);
				};
			});
			return await new Promise((resolve, reject) => {
				const tx = db.transaction(storeName, mode);
				const request = operation(tx.objectStore(storeName));
				tx.oncomplete = () => resolve({ value: request.result });
				tx.onabort = () => reject();
			});
		} catch {
			return { error: "本地备份操作失败，请检查浏览器存储权限和空间。仍可使用 JSON 文件" };
		} finally {
			db?.close();
		}
	}
	function listPoolBackups() {
		return transact("readonly", (store) => store.getAll());
	}
	async function savePoolBackup(input) {
		const data = validatePoolData(input);
		if (data.error) return data;
		return transact("readwrite", (store) => store.add({
			createdAt: Date.now(),
			data
		}));
	}
	async function renamePoolBackup(id, name) {
		const result = await transact("readwrite", (store) => {
			const request = store.get(id);
			request.onsuccess = () => {
				const record = request.result;
				if (record) store.put({
					...record,
					name: name.trim()
				});
			};
			return request;
		});
		if (result.error) return result;
		if (!result.value) return { error: "备份已删除，请重新展开本地备份" };
		return { value: id };
	}
	function deletePoolBackup(id) {
		return transact("readwrite", (store) => store.delete(id));
	}
	var modeKeys = [
		"ModeID",
		"ModeId",
		"modeId",
		"modeID",
		"gameMode",
		"GameMode",
		"_gameMode",
		"resourceModeId",
		"mode_id",
		"game_mode",
		"_modeId",
		"mode"
	];
	var sectionKeys = [
		"Section",
		"section",
		"SectionID",
		"sectionId",
		"_section",
		"resourceSectionId",
		"section_id",
		"sectionID"
	];
	function pair(object) {
		const mode = positiveId(field(object, ...modeKeys));
		const raw = field(object, ...sectionKeys);
		if (mode && /^\d{1,7}$/.test(String(raw))) return {
			mode,
			section: Number(raw)
		};
	}
	function uniqueScope(sources) {
		const pairs = new Map();
		for (const value of sources) {
			const scope = pair(value);
			if (!scope) continue;
			pairs.set(scope.mode + "/" + scope.section, scope);
		}
		if (pairs.size > 1) return { error: "检测到多个场次，请打开游戏原生将池核对" };
		return pairs.values().next().value;
	}
	function scopeFromWindow(win) {
		const vo = field(win, "vo", "_vo");
		return uniqueScope([
			win,
			vo,
			field(vo, "info"),
			field(win, "info"),
			field(win, "modeVO", "modeVo")
		]);
	}
	function resolvePoolMode(env, manual) {
		const win = env.poolWindow;
		const selected = manual === "74/4" ? {
			mode: 74,
			section: 4
		} : manual === "161/3" ? {
			mode: 161,
			section: 3
		} : null;
		const scope = win ? scopeFromWindow(win) : selected;
		if (!scope) return { error: win ? "原生将池场次尚未确定，请刷新" : "自动识别需要打开游戏原生将池，也可手选场次" };
		if (scope.error) return scope;
		const { mode, section } = scope;
		if (selected && (mode !== selected.mode || section !== selected.section)) return { error: "原生将池与所选场次不同，请切回自动识别" };
		let captured;
		query(shadow(env.shield, "GetHasGeneralNumByModeIdAndSectionByVO", (...args) => {
			captured = args.find((arg) => arg?.InFactGeneralList != null);
			return 0;
		}), "GetHasGeneralNumByModeIdAndSection", [mode, section]);
		const vo = captured ?? env.modeVO;
		const id = positiveId(vo?.Id);
		if (!id || !vo.InFactGeneralList || !captured && !pair(vo)) return { error: "本场武将配置尚未加载，请打开游戏原生将池" };
		const actualMode = field(vo, ...modeKeys);
		const actualSection = field(vo, ...sectionKeys);
		const windowId = positiveId(field(win, "vo", "_vo")?.Id);
		if (actualMode != null && Number(actualMode) !== mode || actualSection != null && Number(actualSection) !== section || windowId && windowId !== id) return { error: "场次与将池配置冲突，请重新读取" };
		return {
			mode,
			section,
			vo,
			id
		};
	}
	function readScheme(runtime, shield, mode, section, target) {
		const bound = positiveId(field(query(shield, "GetShieldGeneralGameModelNode", [mode, section]), "scheme_id", "SchemeId", "schemeId"));
		if (!bound) return { error: "未读取到当前场次绑定的将池" };
		const schemes = runtime.collectionValues(shield.clientSchemeList);
		const scheme = Array.isArray(shield.clientSchemeList) && !schemes.length ? void 0 : schemes.find((entry) => Number(entry?.scheme_id) === target) ?? query(shield, "GetShieldGeneralSChemeNode", [target]);
		if (Number(scheme?.scheme_id) !== target) return { error: "方案尚未加载，请先打开游戏原生将池，再刷新" };
		if ([
			"locked",
			"is_locked",
			"isLocked"
		].some((key) => flag(scheme[key]) === true)) return { error: `将池 ${target} 已锁定` };
		return { bound };
	}
	function readIds(runtime, collection) {
		const ids = runtime.collectionValues(collection).map((item) => positiveId(typeof item === "object" ? field(item, "Id", "GeneralID", "id") : item));
		if (ids.includes(void 0) || ids.length !== new Set(ids).size) return null;
		return new Set(ids);
	}
	function readSwitches(shield, modeId, ids, bound, target) {
		const calls = [];
		let openCount = query(shadow(shield, "GetShieldGeneralState", (...args) => {
			calls.push(args);
			return query(shield, "GetShieldGeneralState", args);
		}), "GetNowOpenGeneralCntById", [modeId]);
		const index = [0, 1].find((i) => calls.length > 1 && calls.every((args) => Number(args[i]) === bound) && calls.some((args) => Number(args[1 - i]) !== bound && ids.has(Number(args[1 - i]))));
		const states = new Map();
		if (index === void 0) return {
			states,
			openCount: target === bound ? openCount : void 0
		};
		if (target !== bound) {
			let queriedTarget = false;
			openCount = query(shadow(shield, "GetShieldGeneralState", (...args) => {
				args[index] = target;
				queriedTarget = true;
				return query(shield, "GetShieldGeneralState", args);
			}), "GetNowOpenGeneralCntById", [modeId]);
			if (!queriedTarget) openCount = void 0;
		}
		for (const id of ids) {
			const args = index === 0 ? [target, id] : [id, target];
			states.set(id, flag(query(shield, "GetShieldGeneralState", args)));
		}
		return {
			states,
			openCount,
			schemeArgument: index + 1
		};
	}
	function itemId(item) {
		const info = field(item, "GeneralInfo", "generalInfo", "_generalInfo", "GeneralConfig");
		const keys = [
			"GeneralID",
			"GeneralId",
			"generalID",
			"generalId",
			"_generalID",
			"_generalId",
			"uGeneralId"
		];
		return positiveId(field(item, ...keys)) ?? positiveId(field(info, ...keys, "Id", "ID", "id"));
	}
	function inventory(runtime, own, ids) {
		const found = new Map();
		const roots = [field(own, "SelfGeneralDict"), own.selfGeneralDict];
		const seen = new Set();
		for (const root of roots) {
			const pending = [root];
			while (pending.length) {
				const entry = pending.pop();
				if (!entry || typeof entry !== "object" || seen.has(entry)) continue;
				seen.add(entry);
				if (seen.size > 3e4) return null;
				if ("IsForever" in entry || "CheckIsClosed" in entry) {
					const id = itemId(entry);
					if (ids.has(id)) found.set(id, entry);
				} else for (const child of runtime.collectionValues(entry)) pending.push(child);
			}
		}
		return found;
	}
	function itemFlag(item, key) {
		const value = field(item, key);
		return flag(typeof value === "function" ? query(item, key, []) : value);
	}
	function readPoolState(runtime, target, manual, previous) {
		if (previous && previous.manual === manual && previous.pool.target !== target && !previous.pool.error && !previous.pool.issues.length && previous.stage === runtime.stage) {
			const pool = readGeneralPool(runtime, previous.env, target, manual, previous.pool);
			if (!pool.error && !pool.issues.length) return {
				...previous,
				pool
			};
		}
		const env = runtime.getPoolEnvironment();
		return {
			pool: readGeneralPool(runtime, env, target, manual),
			manual,
			env,
			stage: env?.stage,
			shield: env?.shield,
			own: env?.own
		};
	}
	function matchesInventory(previous, counts, ids, fixed) {
		return previous.mode === counts.mode && previous.section === counts.section && previous.modeId === counts.modeId && previous.bound === counts.bound && previous.owned === counts.ownedCount && previous.rows.length === ids.size && previous.rows.every((row) => ids.has(row.id) && row.fixed === fixed.has(row.id));
	}
	function readInventoryRows(runtime, own, ids, fixed, states, target) {
		const items = inventory(runtime, own, ids);
		if (!items) return null;
		const rows = [];
		for (const id of ids) {
			const direct = query(own, "getOwnGeneral", [id]);
			const item = itemId(direct) === id ? direct : items.get(id);
			const permanent = itemFlag(item, "IsForever") ?? flag(query(own, "HasGeneral", [id]));
			const usable = itemFlag(item, "CanUse");
			const mandatory = fixed.has(id);
			const state = states.get(id);
			const closed = mandatory ? false : state ?? flag(query(item, "CheckIsClosed", [target]));
			rows.push({
				id,
				permanent,
				usable,
				fixed: mandatory,
				closed
			});
		}
		rows.sort((a, b) => a.id - b.id);
		return rows;
	}
	function readGeneralPool(runtime, env, target, manual = "", previous) {
		if (!env) return { error: "Laya 舞台尚未就绪" };
		const { shield, own } = env;
		if (env.ambiguous) return { error: "检测到多个将池窗口，请等待切场完成后刷新" };
		if (env.sceneManager?.IsGameScene) return { error: "请返回大厅读取将池" };
		if (!shield || !own) return { error: "未找到管理器，请打开游戏原生将池后刷新" };
		if (![
			1,
			2,
			3
		].includes(target)) return { error: "请选择将池一至三" };
		const scope = resolvePoolMode(env, manual);
		if (scope.error) return scope;
		const { mode, section, vo, id: modeId } = scope;
		const modeInfo = {
			mode,
			section,
			modeId
		};
		const scheme = readScheme(runtime, shield, mode, section, target);
		if (scheme.error) return scheme;
		const { bound } = scheme;
		const schemeInfo = {
			...modeInfo,
			bound
		};
		const ids = readIds(runtime, vo.InFactGeneralList);
		const fixed = readIds(runtime, vo.CantCloseGeneralList);
		if (!ids || !fixed) return { error: "模式武将名单包含无效或重复 ID" };
		if (!ids.size) return { error: "模式武将名单为空" };
		for (const id of fixed) ids.add(id);
		const minimum = positiveId(vo.MinGOpen);
		const { states, openCount, schemeArgument } = readSwitches(shield, modeId, ids, bound, target);
		const ownedCount = query(shield, "GetHasGeneralNumByModeIdAndSection", [mode, section]);
		const counts = {
			...schemeInfo,
			schemeArgument,
			ownedCount,
			openCount
		};
		if (previous && !matchesInventory(previous, counts, ids, fixed)) return { error: "将池信息已变化，请刷新" };
		const rows = previous ? previous.rows.map((row) => ({
			...row,
			closed: row.fixed ? false : states.get(row.id)
		})) : readInventoryRows(runtime, own, ids, fixed, states, target);
		if (!rows) return { error: "库存过大，未能完整读取" };
		const owned = rows.filter((row) => row.permanent);
		const enabled = owned.filter((row) => row.closed === false);
		const unknown = rows.filter((row) => row.permanent === null || row.permanent && !row.fixed && states.get(row.id) == null);
		const issues = [];
		if (mode === 161 && section === 3 && (!minimum || !fixed.size)) issues.push("缺少强制名单或最低人数");
		else if (!fixed.size && runtime.collectionValues(env.poolWindow?.cantCloseList).length) issues.push("原生窗口显示有强制武将，模式名单尚未加载完整");
		if (!schemeArgument) issues.push("未确认方案参数位置");
		if (unknown.length) issues.push(`${unknown.length} 名武将的归属或方案开关未核实`);
		if (ownedCount !== owned.length) issues.push(`永久拥有 ${owned.length}，游戏计数 ${ownedCount ?? "未知"}`);
		if (openCount !== enabled.length) issues.push(`开启 ${enabled.length}，游戏计数 ${openCount ?? "未知"}`);
		return {
			...counts,
			target,
			minimum,
			rows,
			issues,
			owned: owned.length,
			enabled: enabled.length,
			fixedOpen: enabled.filter((row) => row.fixed).length
		};
	}
	function exportGeneralPool(pool) {
		if (!pool || pool.error || pool.issues.length) return { error: "将池尚未核实，无法导出" };
		const enabledIds = pool.rows.filter((row) => row.permanent && row.closed === false).map((row) => row.id);
		if (!enabledIds.length) return { error: "没有可导出的武将" };
		return {
			format: "sgsol-pool/v1",
			mode: pool.mode,
			section: pool.section,
			sourceScheme: pool.target,
			enabledIds
		};
	}
	var generalPool_default = "#tab-settings .pool-settings-actions{grid-template-columns:repeat(2,minmax(0,1fr));gap:6px;padding:4px 2px;display:grid}#tab-settings .pool-settings-actions .calRes{height:28px;color:var(--text-gold);background:var(--bg-secondary);border:1px solid #8b7043;padding:0 2px;font-size:13px;line-height:26px}#tab-settings .pool-settings-actions .calRes:hover{background:var(--bg-hover);border-color:var(--text-gold-light)}#dxc-pool{--pool-gold:#f2de9c;--pool-line:#574832;color:#d3c4a4;text-align:left;--lightningcss-light: ;--lightningcss-dark:initial;color-scheme:dark;background:#231f1b;border:1px solid #8b7043;border-radius:12px;width:min(580px,95vw);max-height:92dvh;margin:auto;padding:0;font:14px/1.6 Microsoft YaHei,sans-serif;position:fixed;inset:0;overflow:hidden;transform:none;box-shadow:0 16px 70px #0009}#dxc-pool[open]{flex-direction:column;display:flex}#dxc-pool::backdrop{background:#0c0807a8}#dxc-pool header,#dxc-pool .pool-actions,#pool-list>div{flex-wrap:wrap;align-items:center;gap:6px;display:flex}#dxc-pool header{cursor:grab;touch-action:none;-webkit-user-select:none;user-select:none;background:linear-gradient(110deg,#433525,#241f1a);padding:12px 16px}#dxc-pool.is-dragging header{cursor:grabbing}#pool-title{color:var(--pool-gold);letter-spacing:2px;margin:0 auto 0 0;font-size:18px}#pool-message{overflow-wrap:anywhere;background:#191613;padding:6px 16px;font-size:13px}#dxc-pool fieldset{overscroll-behavior:contain;border:0;grid-template-columns:minmax(0,1fr);gap:10px;min-width:0;min-height:0;margin:0;padding:14px 16px;display:grid;overflow:auto}#dxc-pool :is(button,input,select){color:#d3c4a4;font:inherit;border:1px solid var(--pool-line);background:#302920;border-radius:6px;min-width:0;padding:5px 10px}#dxc-pool button{appearance:none;box-shadow:none}#dxc-pool .pool-actions>button,#pool-backups .pool-actions>button{color:#d6bd8d;text-shadow:none;background:#30271f;border-color:#665237;font-weight:500}#dxc-pool .pool-actions>button:hover,#pool-backups .pool-actions>button:hover{color:#f2de9c;background:#45351f;border-color:#b69a61}#dxc-pool :is(select,.pool-actions span,#pool-apply,#pool-save,#pool-backup,#pool-import){flex:1}#dxc-pool :is(button,summary,select){cursor:pointer;white-space:nowrap}#dxc-pool button:disabled{cursor:default;opacity:.5}#dxc-pool button:enabled:hover:where(:not(.pool-tabs>button)){color:var(--pool-gold);background:#493924;border-color:#b69a61}#dxc-pool #pool-apply:enabled{color:#241b10;background:linear-gradient(#eed594,#cfab68);border-color:#edcf8b;font-weight:600}#dxc-pool .pool-tabs{box-shadow:inset 0 -1px var(--pool-line);display:flex}#dxc-pool .pool-tabs>button{color:#d3c4a4;background:0 0;border:0;border-bottom:2px solid #0000;border-radius:0;flex:1;padding:8px 0;font-weight:500}#dxc-pool .pool-tabs>button:enabled:hover{color:var(--pool-gold);background:#ffd7800f}#dxc-pool .pool-tabs>button[aria-pressed=true]{color:var(--pool-gold);border-bottom-color:currentColor;font-weight:700}#dxc-pool .pool-tabs>button:focus-visible{outline:2px solid var(--pool-gold);outline-offset:-3px}#dxc-pool .pool-question{box-sizing:border-box;color:#d3c4a4;width:min(360px,82vw);max-height:80vh;font:inherit;overflow-wrap:anywhere;background:#231f1b;border:1px solid #947647;border-radius:10px;margin:auto;padding:18px;overflow:auto;box-shadow:0 12px 36px #0009}#dxc-pool .pool-question::backdrop{background:#00000073}#dxc-pool .pool-question form{white-space:pre-line;grid-template-columns:minmax(0,1fr);gap:12px;margin:0;display:grid}#dxc-pool .pool-question strong{color:var(--pool-gold)}#dxc-pool .pool-question footer{justify-content:flex-end;gap:8px;display:flex}#dxc-pool .pool-question button[type=submit]{color:#241b10;background:var(--pool-gold)}#dxc-pool .pool-warning{color:#ffa993}#pool-summary,#pool-preview{white-space:pre-wrap;overflow-wrap:anywhere;background:#1b1815;border-radius:6px;margin:0;padding:10px 12px}#pool-preview{white-space:normal;border:1px solid var(--pool-line)}#pool-preview strong,#pool-summary,#pool-list .pool-open{color:var(--pool-gold)}#pool-summary:empty{display:none}#pool-current input{box-sizing:border-box;width:100%}#pool-list,#pool-backups,#pool-groups{max-height:30vh;margin-top:6px;font-size:13px;overflow:auto}#pool-groups{margin-bottom:10px}#pool-list>div,#pool-backups>div,#pool-groups details{border-bottom:1px solid var(--pool-line);padding:5px 4px}#pool-backups span{overflow-wrap:anywhere;min-width:145px}#pool-list>div>span{margin-left:auto}#dxc-pool summary{color:var(--pool-gold);padding:3px 0}#dxc-pool #generalPoolTooltip{overflow-wrap:anywhere;width:max-content;max-width:75%;white-space:normal!important}";
	function downloadPool(data) {
		const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
		const link = document.createElement("a");
		const url = URL.createObjectURL(blob);
		link.href = url;
		link.download = `sgsol-${data.mode}-${data.section}-${data.sourceScheme}-${data.enabledIds.length}.json`;
		link.click();
		setTimeout(() => URL.revokeObjectURL(url), 3e3);
	}
	function status(row) {
		if (row.permanent === null) return "归属未知";
		if (!row.permanent) return row.usable ? "临时可用" : "未永久拥有";
		if (row.fixed) return "强制开启";
		if (row.closed === null) return "开关未知";
		return row.closed ? "关闭" : "开启";
	}
	function createPoolDialog() {
		const panel = document.createElement("dialog");
		panel.id = "dxc-pool";
		panel.setAttribute("aria-labelledby", "pool-title");
		panel.innerHTML = `
    <style>${generalPool_default}</style>
    <header>
      <h2 id="pool-title">将池管理</h2>
      <button type="button" id="pool-close" aria-label="关闭将池管理">关闭</button>
    </header>
    <div id="pool-message" role="status"></div>
    <fieldset>
      <div class="pool-actions">
        <select aria-label="场次" id="pool-mode">
          <option value="">自动识别场次（需打开原生将池）</option>
          <option value="74/4">军八 74/4</option>
          <option value="161/3">斗地主练习 161/3</option>
        </select>
        <button type="button" id="pool-refresh">刷新</button>
      </div>
      <div class="pool-tabs" role="group" aria-label="选择写入将池">
        <button type="button" data-scheme="1" aria-pressed="true">将池一</button>
        <button type="button" data-scheme="2" aria-pressed="false">将池二</button>
        <button type="button" data-scheme="3" aria-pressed="false">将池三</button>
      </div>
      <div id="pool-summary"></div>
      <div class="pool-actions">
        <button type="button" id="pool-import">导入 JSON</button>
        <input id="pool-json" type="file" accept=".json,application/json" hidden />
        <button type="button" id="pool-backup">保存本地备份</button>
        <button type="button" id="pool-save">导出 JSON</button>
      </div>
      <details id="pool-history">
        <summary>本地备份</summary>
        <small>仅保存在此浏览器的当前站点，同站点账号共享。清除站点数据会删除备份。</small>
        <div id="pool-backups"></div>
      </details>
      <section id="pool-preview" hidden>
        <strong id="pool-source"></strong>
        <div id="pool-change"></div>
        <div class="pool-warning">名单中未包含的可关闭武将将被关闭。强制武将保留开启。</div>
        <div id="pool-groups"></div>
        <div class="pool-actions">
          <button type="button" id="pool-cancel">取消预览</button>
          <button type="button" id="pool-apply"></button>
        </div>
      </section>
      <div id="pool-current">
        <input type="search" aria-label="搜索武将" placeholder="搜索当前将池 · 武将名或 ID" />
        <div id="pool-list"></div>
      </div>
    </fieldset>`;
		document.body.append(panel);
		return panel;
	}
	function generalName(id) {
		return `${CharacterConfig.GetInstance().getGeneralName(id) || "未知武将"} #${id}`;
	}
	function renderGroups(container, groups) {
		container.replaceChildren();
		for (const [key, title] of Object.entries({
			close: "需要关闭",
			open: "需要开启",
			fixed: "强制保留",
			kept: "已经开启",
			unowned: "未永久拥有，跳过",
			unknown: "不在本场名单，跳过"
		})) {
			const ids = groups[key];
			if (!ids.length) continue;
			const group = document.createElement("details");
			group.open = key === "close" || key === "open";
			const heading = document.createElement("summary");
			heading.textContent = `${title} · ${ids.length}`;
			const names = document.createElement("div");
			names.textContent = ids.map((id) => key === "unknown" ? "#" + id : generalName(id)).join("、");
			group.append(heading, names);
			container.append(group);
		}
	}
	function mountGeneralPool(root) {
		const settings = root.querySelector("#tab-settings");
		if (!settings || document.getElementById("dxc-pool")) return;
		const launch = document.createElement("button");
		launch.type = "button";
		launch.className = "calRes";
		launch.textContent = "将池管理";
		launch.setAttribute("aria-haspopup", "dialog");
		const welfare = settings.querySelector("#openWelfareBtn");
		const actions = document.createElement("div");
		actions.className = "pool-settings-actions";
		actions.append(launch);
		if (welfare) {
			welfare.before(actions);
			actions.append(welfare);
		} else settings.append(actions);
		const panel = createPoolDialog();
		const find = (selector) => panel.querySelector(selector);
		const mode = find("#pool-mode");
		const save = find("#pool-save");
		const backup = find("#pool-backup");
		const message = find("#pool-message");
		const summary = find("#pool-summary");
		const list = find("#pool-list");
		const search = find("input[type=\"search\"]");
		const file = find("#pool-json");
		const history = find("#pool-history");
		const preview = find("#pool-preview");
		const apply = find("#pool-apply");
		const close = find("#pool-close");
		let target = 1;
		let snapshot;
		let switchState;
		let pending;
		let generation = 0;
		let submitting = false;
		let cancelQuestion;
		function askPool(action, description, initialName) {
			cancelQuestion?.();
			const dialog = document.createElement("dialog");
			dialog.className = "pool-question";
			dialog.setAttribute("aria-labelledby", "pool-question-title");
			dialog.setAttribute("aria-describedby", "pool-question-description");
			dialog.innerHTML = `
      <form>
        <strong id="pool-question-title"></strong>
        <div id="pool-question-description"></div>
        <input type="text" aria-label="备份名称" />
        <footer>
          <button type="button">取消</button>
          <button type="submit"></button>
        </footer>
      </form>
    `;
			const form = dialog.querySelector("form");
			const input = form.querySelector("input");
			const cancel = form.querySelector("button[type=\"button\"]");
			const editing = initialName !== void 0;
			form.querySelector("strong").textContent = action;
			form.querySelector("#pool-question-description").textContent = description;
			form.querySelector("button[type=\"submit\"]").textContent = editing ? "保存" : action;
			input.hidden = !editing;
			input.value = initialName ?? "";
			cancel.autofocus = !editing;
			panel.append(dialog);
			return new Promise((resolve) => {
				function finish(value) {
					cancelQuestion = void 0;
					dialog.close();
					dialog.remove();
					resolve(value);
				}
				cancelQuestion = () => finish(null);
				cancel.onclick = cancelQuestion;
				dialog.oncancel = (event) => {
					event.preventDefault();
					finish(null);
				};
				form.onsubmit = (event) => {
					event.preventDefault();
					finish(editing ? input.value : true);
				};
				dialog.showModal();
				if (editing) input.select();
			});
		}
		function notice(text, error = false) {
			message.textContent = text;
			message.classList.toggle("pool-warning", error);
			if (error) {
				addTooltip(message.innerHTML, "generalPoolTooltip", 4e3, "", null, true);
				const tooltip = document.getElementById("generalPoolTooltip");
				if (tooltip) panel.append(tooltip);
			}
		}
		function discardPreview() {
			cancelQuestion?.();
			pending = void 0;
			preview.hidden = true;
			find("#pool-current").hidden = false;
			find("#pool-groups").replaceChildren();
		}
		function clear(reason) {
			generation++;
			discardPreview();
			snapshot = void 0;
			switchState = void 0;
			save.disabled = backup.disabled = true;
			summary.textContent = "";
			notice(reason);
			list.replaceChildren();
		}
		function renderRows() {
			if (!snapshot) return;
			const filter = search.value.trim();
			const fragment = document.createDocumentFragment();
			for (const row of snapshot.rows) {
				const name = generalName(row.id);
				if (!name.includes(filter)) continue;
				const item = document.createElement("div");
				item.textContent = name;
				const label = document.createElement("span");
				label.textContent = status(row);
				if (row.permanent && row.closed === false) item.className = "pool-open";
				item.append(label);
				fragment.append(item);
			}
			list.replaceChildren(fragment.childElementCount ? fragment : "未找到匹配的武将");
			list.scrollTop = 0;
		}
		function read(previous) {
			return readPoolState(laya, target, mode.value, previous);
		}
		function display(state) {
			const { pool } = state;
			if (pool.error) return notice(pool.error, true);
			summary.textContent = `${pool.mode}/${pool.section} · 绑定将池 ${pool.bound} · 当前目标 ${pool.target}\n已开启 ${pool.enabled}（含强制 ${pool.fixedOpen}） · 永久 ${pool.owned} · 最低 ${pool.minimum ?? "—"}`;
			snapshot = pool;
			renderRows();
			if (pool.issues.length) return notice("未核实 · " + pool.issues.join("，"), true);
			switchState = state;
			notice("已核实 · 当前游戏名单");
			save.disabled = backup.disabled = !pool.enabled;
			return state;
		}
		function refresh(previous) {
			clear("");
			try {
				return display(read(previous));
			} catch {
				clear("");
				notice("将池读取失败，请刷新", true);
			}
		}
		function showPreview(data, label) {
			const state = refresh();
			if (!state) return;
			const plan = previewPool(state.pool, data);
			if (plan.error) return notice(plan.error, true);
			pending = {
				state,
				plan
			};
			const { pool } = state;
			const { groups, expected, blocked } = plan;
			find("#pool-source").textContent = `${label} · 来源将池 ${plan.data.sourceScheme}`;
			find("#pool-change").textContent = `将池 ${target} · 开启人数 ${pool.enabled} → ${expected} · 开 ${groups.open.length} / 关 ${groups.close.length}`;
			renderGroups(find("#pool-groups"), groups);
			apply.textContent = `应用到 ${pool.mode}/${pool.section} 将池 ${target}`;
			apply.disabled = Boolean(blocked);
			history.open = false;
			preview.hidden = false;
			find("#pool-current").hidden = true;
			notice(blocked || "待确认 · 尚未修改游戏", Boolean(blocked && (groups.open.length || groups.close.length)));
		}
		apply.onclick = async () => {
			if (submitting || !pending || apply.disabled) return;
			const { state, plan } = pending;
			const { open, close, unowned, unknown } = plan.groups;
			if (!await askPool("确认修改", `${apply.textContent}？\n开启 ${open.length} 名，关闭 ${close.length} 名，跳过 ${unowned.length + unknown.length} 名。\n预计开启 ${plan.expected} 名。确认后将修改游戏内将池。`)) return;
			const token = ++generation;
			submitting = true;
			setControlsDisabled(true);
			notice("正在核对并提交，请稍候…");
			try {
				const result = await applyPool(state, plan.data, () => token === generation ? read() : void 0);
				clear("");
				if (result.error) return notice(result.error, true);
				display(result.verified);
				notice(`已复核 · 将池 ${target} 已开启 ${plan.expected} 名`);
			} finally {
				submitting = false;
				setControlsDisabled(false);
			}
		};
		function setControlsDisabled(disabled) {
			close.disabled = disabled;
			find("fieldset").disabled = disabled;
		}
		function currentExport() {
			const previous = exportGeneralPool(snapshot);
			if (previous.error) return previous;
			const state = refresh();
			if (!state) return;
			const current = exportGeneralPool(state.pool);
			if (JSON.stringify(previous) !== JSON.stringify(current)) return { error: "将池已变化，请核对新名单再导出" };
			return current;
		}
		function download(data) {
			if (!data) return;
			if (data.error) return notice(data.error, true);
			try {
				downloadPool(data);
			} catch {
				notice("将池导出失败，请检查浏览器的下载权限", true);
			}
		}
		let historyRequest = 0;
		async function showBackups() {
			const request = ++historyRequest;
			const container = find("#pool-backups");
			container.textContent = "正在读取…";
			const result = await listPoolBackups();
			if (request !== historyRequest || !panel.open) return;
			container.textContent = result.error ?? (result.value.length ? "" : "暂无备份");
			for (const record of result.value?.reverse() ?? []) {
				const row = document.createElement("div");
				row.className = "pool-actions";
				const data = validatePoolData(record.data);
				const name = typeof record.name === "string" ? record.name : "";
				const time = new Date(record.createdAt).toLocaleString();
				const label = name ? `${name} · ${time}` : time;
				const text = document.createElement("span");
				text.textContent = data.error ? label + " · 无效备份" : `${label} · ${data.mode}/${data.section} · 将池 ${data.sourceScheme} · ${data.enabledIds.length} 名`;
				row.append(text);
				const action = (title, handler) => {
					const button = document.createElement("button");
					button.type = "button";
					button.textContent = title;
					button.onclick = handler;
					row.append(button);
				};
				if (!data.error) {
					action("预览导入", () => showPreview(data, label));
					action("下载", () => download(data));
				}
				action("重命名", async () => {
					const input = await askPool("重命名备份", "输入备份名称，留空恢复默认名称", name);
					if (input === null || input.trim() === name) return;
					const result = await renamePoolBackup(record.id, input);
					if (request !== historyRequest || !panel.open) return;
					if (result.error) return notice(result.error, true);
					showBackups();
					notice("已更新本地备份名称");
				});
				action("删除", async () => {
					if (!await askPool("删除备份", "删除此浏览器中的备份？\n" + text.textContent)) return;
					const result = await deletePoolBackup(record.id);
					if (!panel.open) return;
					if (result.error) return notice(result.error, true);
					showBackups();
				});
				container.append(row);
			}
		}
		save.onclick = () => download(currentExport());
		backup.onclick = async () => {
			const data = currentExport();
			if (!data) return;
			if (data.error) return notice(data.error, true);
			const token = generation;
			backup.disabled = true;
			const result = await savePoolBackup(data);
			if (!panel.open) return;
			if (history.open) showBackups();
			backup.disabled = !snapshot?.enabled || Boolean(snapshot.issues.length);
			if (token !== generation) return;
			if (result.error) return notice(result.error, true);
			notice("已保存到本地备份");
			history.open = true;
		};
		history.ontoggle = () => {
			if (history.open) showBackups();
		};
		find("#pool-import").onclick = () => {
			file.value = "";
			file.click();
		};
		file.onchange = async () => {
			const selected = file.files[0];
			if (!selected) return;
			discardPreview();
			const token = ++generation;
			const data = await readPoolFile(selected);
			if (token !== generation) return;
			if (data.error) return notice(data.error, true);
			showPreview(data, selected.name);
		};
		find("#pool-cancel").onclick = () => {
			discardPreview();
			notice("已取消预览，未修改游戏");
		};
		launch.onclick = () => {
			panel.showModal();
			refresh();
			bindDraggableDialog(panel, find("header"));
		};
		close.onclick = () => panel.close();
		panel.oncancel = (event) => {
			if (submitting) event.preventDefault();
		};
		panel.onclose = () => {
			clear("");
			history.open = false;
			find("#pool-backups").replaceChildren();
			search.value = "";
		};
		find("#pool-refresh").onclick = () => refresh();
		mode.onchange = () => refresh();
		search.oninput = renderRows;
		const schemes = panel.querySelectorAll("[data-scheme]");
		for (const button of schemes) button.onclick = () => {
			target = Number(button.dataset.scheme);
			for (const entry of schemes) entry.setAttribute("aria-pressed", String(entry === button));
			refresh(switchState);
		};
		window.addEventListener("dxc-switch-scene", () => clear("场景已切换，请刷新"));
	}
	function configureViewport(globalConfig) {
		window.WDVerSion = "1.0.0";
		window.padding = globalConfig.padding || 0;
		Object.defineProperty(window, "innerWidth", {
			configurable: true,
			enumerable: true,
			get() {
				const padding = Math.max(0, Number(window.padding) || 0);
				return document.documentElement.clientWidth - padding;
			}
		});
	}
	async function waitForFrameEnvironment() {
		while (true) {
			if (typeof JSZipUtils !== "undefined" && typeof CtrUtil !== "undefined" && typeof CtrUtil?.Ctr?.Ofb_Dec !== "undefined" && typeof ChannelUtils !== "undefined" && document.getElementById("bgDiv")) return "legacy";
			if (typeof PUERTS_JS_RESOURCES !== "undefined") return "puerts";
			await sleep(1e3);
		}
	}
	var STYLE_ID = "dxc-shell-style";
	function ensureStyle() {
		let style = document.getElementById(STYLE_ID);
		if (style) return;
		style = document.createElement("style");
		style.id = STYLE_ID;
		style.textContent = `
    #tracker-shell {
      position: fixed;
      overflow: hidden;
      resize: vertical;
      top: 31px;
      right: 155px;
      width: 230px;
      height: 500px;
      z-index: 10000000000;
      display: flex;
      flex-direction: column;
      color: #f2de9c;
      background: rgb(35, 32, 29);
      user-select: none;
      text-align: left;
      transition: width 200ms, opacity 200ms;
      border-radius: 8px;
      transform-origin: top right;
      transform: translate(0px, 0px);
    }
    #tracker-shell.collapsed {
      height: 30px !important;
      width: 75px !important;
      opacity: 0.6 !important;
      resize: none !important;
    }
    #tracker-shell .header {
      margin: 1px;
      user-select: none;
      touch-action: none;
      cursor: grab;
      display: flex;
      align-items: center;
      font-size: 20px;
      border-radius: 5px;
    }
    #tracker-shell #title {
      margin-right: auto;
    }
    #tracker-shell #toggle-me {
      text-align: center;
      color: #f2de9c;
      background: rgb(107, 30, 30);
      border-radius: 6px;
      width: 26px;
      height: 26px;
      border: 1px solid rgb(212, 212, 162);
      cursor: pointer;
      user-select: none;
      display: flex;
      align-items: center;
      justify-content: center;
      margin: 1px;
      font-size: 20px;
    }
    #tracker-shell #toggle-me:hover {
      background-color: rgb(130, 30, 30);
    }
    #tracker-shell .tracker-content {
      border: none;
      width: 230px;
      height: 100%;
      margin: 0px;
      overflow: hidden;
    }
    #tracker-shell.collapsed .tracker-content {
      display: none !important;
    }
  `;
		document.head.appendChild(style);
	}
	function createMainShell(version) {
		ensureStyle();
		const div = document.createElement("div");
		div.id = "tracker-shell";
		const header = document.createElement("p");
		header.id = "header";
		header.className = "header";
		const title = document.createElement("span");
		title.id = "title";
		title.style = "margin-right: auto;";
		title.innerText = "三国杀小抄" + version;
		div.appendChild(header);
		const btn = document.createElement("button");
		btn.innerText = "-";
		btn.id = "toggle-me";
		btn.type = "button";
		header.appendChild(title);
		header.appendChild(btn);
		document.body.appendChild(div);
		bindTrackerVisibilityShortcut();
		const iframe = document.createElement("div");
		iframe.className = "tracker-content";
		div.append(iframe);
		return {
			div,
			iframe
		};
	}
	var INTERFACE_HTML_URL = "https://www.desuwa.link/tracker/iframe.html";
	async function loadInterfaceHtml(force = false) {
		const response = await fetch(INTERFACE_HTML_URL, { cache: force ? "reload" : "default" });
		if (!response.ok) throw new Error(`加载小抄界面失败：${response.status} ${response.statusText}`);
		return response.text();
	}
	var version = "0.22.0";
	var GAME_SIZE_DEBOUNCE_MS = 150;
	function getTrackedHandNumbers(seatID) {
		const config = CardConfig.GetInstance();
		return tracker.getTrackedPlayerHandCardIDs(seatID).map((id) => config.getCardNumber(id)).filter((number) => number > 0);
	}
	async function Init() {
		configureViewport(globalConfig);
		startGameSizeUpdates();
		console.info("🚀 初始化...");
		if (await waitForFrameEnvironment() === "legacy") await initFrame();
		return true;
	}
	function updateViewportCenter() {
		document.documentElement.style.setProperty("--sgs-center-x", `${window.innerWidth / 2}px`);
	}
	var updateTimeout = null;
	var overflowFrame = null;
	var frameReady = null;
	function startGameSizeUpdates() {
		subscribeWindowResize(() => {
			updateViewportCenter();
			scheduleSetGameSize();
		});
	}
	function scheduleSetGameSize() {
		if (updateTimeout !== null) clearTimeout(updateTimeout);
		updateTimeout = setTimeout(() => {
			updateTimeout = null;
			setGameSize();
		}, GAME_SIZE_DEBOUNCE_MS);
	}
	function initFrame() {
		frameReady ??= createFrame();
		return frameReady;
	}
	async function createFrame() {
		try {
			document.getElementById("bgDiv").firstElementChild.draggable = false;
			document.querySelector("link[rel=stylesheet]")?.remove();
		} catch {
			console.error("移除4399服的CSS失败");
		}
		createSeatOverlay(globalConfig);
		await addFrame();
		setGameSize();
		bindPeiXiuHandSuitColorRefresh();
		laya.init();
		return ConfigManager.GetInstance().loadAndParseConfigs();
	}
	function setGameSize() {
		const bgDiv = document.getElementById("bgDiv");
		if (bgDiv) bgDiv.style.width = document.documentElement.clientWidth + "px";
		const shell = document.getElementById("tracker-shell");
		if (globalConfig.padding && shell) {
			shell.style.height = "100%";
			shell.style.right = "0px";
			shell.style.top = "0px";
		}
		updateSeatOverlay(tracker.getTrackerRoom());
		if (overflowFrame !== null) cancelAnimationFrame(overflowFrame);
		overflowFrame = requestAnimationFrame(() => {
			overflowFrame = null;
			refreshZoneMirrorOverflow();
		});
	}
	setTrackerSeatUIReader(() => updateSeatOverlay(tracker.getTrackerRoom()));
	async function addFrame() {
		const iframe = createMainShell(version).iframe;
		if (localStorage.getItem("DXCVersion") != version) {
			addTooltip(`小抄已经更新到${version}`, "acTooltip", 15e3);
			localStorage.setItem("DXCVersion", version);
		}
		iframe.innerHTML = await loadInterfaceHtml();
		mountGeneralPool(iframe);
		initInjectedInterface({
			container: iframe,
			expandJiePanel,
			bindDelegatedTooltips
		});
		addDragHint();
		buttonClick();
		initDragElement(globalConfig, globalState, requestWindowResize);
	}
	function buttonClick() {
		const detailBlockSwitchIds = [
			"blockKillEffectSwitch",
			"blockSkinStateSwitch",
			"skipAdWindowSwitch",
			"skipPackageWindowSwitch",
			"blockMvpSettlementSwitch"
		];
		const getSwitchElement = (configKey) => document.getElementById(configKey);
		const setSwitchChecked = (configKey, value) => {
			const element = getSwitchElement(configKey);
			if (element) element.checked = value;
		};
		const setConfigSwitch = (configKey, value) => {
			globalConfig[configKey] = value;
			setSwitchChecked(configKey, value);
		};
		const syncEffectBlockSwitchFromDetails = () => {
			setConfigSwitch("effectBlockSwitch", detailBlockSwitchIds.some((configKey) => Boolean(globalConfig[configKey])));
		};
		const syncDetailBlockSwitches = (switchValue) => {
			detailBlockSwitchIds.forEach((configKey) => setConfigSwitch(configKey, switchValue));
		};
		const switchHandlers = {
			seatUISwitch(switchValue) {
				setSeatOverlayVisible(switchValue);
			},
			cardLabelSwitch() {},
			showNameSwitch() {},
			rogueCitySwitch(switchValue) {
				switchValue && UI.cities ? drawCitiesUI(UI.cities) : drawCitiesUI("");
			},
			debugLogSwitch() {},
			peiXiuMapSwitch(switchValue) {
				setPeiXiuMapWindowVisible(switchValue);
			},
			effectBlockSwitch(switchValue) {
				syncDetailBlockSwitches(switchValue);
			},
			blockKillEffectSwitch() {
				syncEffectBlockSwitchFromDetails();
			},
			blockSkinStateSwitch() {
				syncEffectBlockSwitchFromDetails();
			},
			skipAdWindowSwitch() {
				syncEffectBlockSwitchFromDetails();
			},
			skipPackageWindowSwitch() {
				syncEffectBlockSwitchFromDetails();
			},
			blockMvpSettlementSwitch() {
				syncEffectBlockSwitchFromDetails();
			}
		};
		const switchConfigKeys = Object.keys(switchHandlers);
		const toggle = document.getElementById("toggle-me");
		if (toggle) toggle.onclick = function() {
			globalState.closeIframe = !globalState.closeIframe;
			const container = document.getElementById("tracker-shell");
			if (globalState.closeIframe) {
				container.classList.add("collapsed");
				toggle.innerText = "+";
				document.getElementById("title").innerText = "小抄";
				container.style.top = "31px";
				container.style.right = "155px";
				if (globalConfig.padding) {
					globalConfig.padding = 0;
					requestWindowResize();
					container.style.transform = "translate(0px, 0px)";
				}
			} else {
				container.classList.remove("collapsed");
				toggle.innerText = "-";
				document.getElementById("title").innerText = "三国杀小抄0.22.0";
				expandJiePanel({ defer: true });
			}
		};
		function handleSwitchChange(event) {
			const switchElement = event.target;
			if (!switchElement?.matches?.("input[type=\"checkbox\"]")) return;
			const configKey = switchElement.dataset.configKey || switchElement.id;
			const handler = switchHandlers[configKey];
			if (!handler) return;
			const switchValue = switchElement.checked;
			globalConfig[configKey] = switchValue;
			handler(switchValue);
		}
		if (window.padding == 0) toggle?.click();
		requestWindowResize();
		switchConfigKeys.forEach((configKey) => setSwitchChecked(configKey, Boolean(globalConfig[configKey])));
		const switchRoot = document.getElementById("tracker-shell");
		if (switchRoot && !switchRoot.dataset.switchDelegationBound) {
			switchRoot.dataset.switchDelegationBound = "true";
			switchRoot.addEventListener("change", handleSwitchChange);
		}
		syncEffectBlockSwitchFromDetails();
		const mizhuBtn = document.getElementById("mizhu");
		if (mizhuBtn) mizhuBtn.onclick = function() {
			drawMiZhu(getTrackedHandNumbers(Game.myID));
		};
		const openWelfareBtn = document.getElementById("openWelfareBtn");
		if (openWelfareBtn) openWelfareBtn.onclick = function() {
			laya.ShowWindow("WelfareWindow");
		};
		const blockEffectContainer = document.getElementById("blockEffectContainer");
		const blockEffectDialog = document.getElementById("blockEffectDialog");
		if (blockEffectContainer && blockEffectDialog) {
			const explanation = blockEffectContainer.querySelector(".explanation");
			if (explanation) explanation.onclick = function() {
				blockEffectDialog.showModal();
			};
			const closeBtn = blockEffectDialog.querySelector(".dialog-close-btn");
			if (closeBtn) closeBtn.onclick = function() {
				blockEffectDialog.close();
			};
			blockEffectDialog.onclick = function(event) {
				if (event.target === blockEffectDialog) blockEffectDialog.close();
			};
		}
	}
	function expandJiePanel(options = {}) {
		const { defer = false } = options;
		const apply = () => {
			const layaHeader = document.querySelector(".jie-header");
			if (!layaHeader) return;
			const panelContent = layaHeader.nextElementSibling;
			if (!panelContent) return;
			getPanelContentInner(panelContent);
			panelContent.style.removeProperty("max-height");
			layaHeader.classList.add("active");
		};
		if (defer) requestAnimationFrame(apply);
		else apply();
	}
	var USER_IDENTITY_MESSAGES = new Set([
		"ClientLoginRep",
		"ClientUserDataCounterNtf",
		"SmsgUpdateTaskListToClient",
		"ClientGuildMemberChangeNtf"
	]);
	function handleUserSession(msg, className) {
		if (user.userID !== 0 || !USER_IDENTITY_MESSAGES.has(className)) return;
		const frameReady = initFrame();
		user.userID = msg.userID;
		user.nickname = msg.Nickname || user.nickname || "";
		console.info("[logic] userID: %s", msg.userID);
		frameReady.then(() => {
			const uuidElement = document.getElementById("uuid");
			if (uuidElement) uuidElement.textContent = "id：" + user.userID;
			const nicknameElement = document.getElementById("nickName");
			if (nicknameElement) nicknameElement.textContent = "昵称：" + user.nickname;
		}).catch((error) => {
			console.error("[logic] initFrame failed:", error);
		});
	}
	function logic(msg) {
		try {
			if (!msg) return;
			if (msg.startsWith?.("socket连接关闭")) return;
			if (msg.className === void 0 && msg.ClassName === void 0) return;
			const className = msg.ClassName || msg.className || msg.toString();
			const { ProtoObj, SeatID } = msg;
			if (!isRetainedLogicMessage(className)) return;
			handleUserSession(msg, className);
			switch (className) {
				case "ClientBindKeyRep": break;
				case "decodeSyncGameDataEvent":
					handleAdWindow();
					break;
				case "SsClientVersionNtf":
					tracker.beginTrackerReconnect();
					break;
				case "MsgReconnectGame":
					tracker.degradeTrackerRoom(msg);
					break;
				case "MsgReconnectGameHand":
					tracker.restoreTrackerReconnectHand(msg);
					break;
				case "decodeSSCChatmsgNtf":
					handleChatMessage(msg, ProtoObj);
					break;
				case "decodeClientActSysBroadMsgListResp":
					handleBroadMsg(ProtoObj);
					break;
				case "MsgHeartAliveRep": break;
				case "decodeRogueLikeDataSync":
					handleRogueLike(ProtoObj);
					showShanHeTuSponsorPrompt(ProtoObj);
					break;
				case "ClientActivitysetDataRep": break;
				case "decodeGameRecordInitInfo":
					if (ProtoObj) Game.updateRecordInfo(ProtoObj);
					break;
				case "GsCModifyUserseatNtf": break;
				case "decodeGsClientUserSeatFlagNtf":
					handleRecordStartGame(msg);
					laya.refreshPlayerNames();
					break;
				case "MsgGamePlayerShowStatusNtf":
					tracker.setTrackerPlayerShowStatuses(msg.SeatData);
					break;
				case "GsCUpdateRoleDataNtf":
					if (msg.StateID === 58 && Game.isRecord && Game.myID === void 0 && SeatID !== void 0) tracker.setTrackerMySeatID(SeatID);
					break;
				case "MsgGameShowFigure":
					if (msg.Figure === 1) tracker.setTrackerFirstHand(SeatID);
					break;
				case "GsCFirstPhaseRole":
					if (SeatID !== void 0) tracker.setTrackerFirstHand(SeatID);
					break;
				case "MsgGameRoundNtf":
					if (msg.isPassed) Game.isPassed = msg.isPassed;
					break;
				case "MsgGameOver":
					handleGameOver(ProtoObj);
					break;
				case "ClientLeavetableRep":
					handleLeaveTable();
					break;
				case "ClientLeavepageNtf":
					if (Game.isGameStart) handleLeaveTable();
					break;
				case "GsClientLookonTerminationNtf":
					handleLeaveTable();
					break;
				case "decodeRougeBaseInfoRep":
					UI.friendGeneral = ProtoObj?.friendGeneral?.length ?? UI.friendGeneral;
					break;
				case "MsgGamePlayCardNtf":
					{
						const cardList = msg.CardList;
						if (!Array.isArray(cardList) || cardList.length === 0) {
							console.warn("[logic] MsgGamePlayCardNtf 缺少 CardList，跳过牌堆初始化");
							break;
						}
						const dictCard = CardConfig.GetInstance().cardIDsOrder.filter((id) => cardList.includes(id));
						const paidui = dictCard.concat(cardList.filter((id) => !dictCard.includes(id))).filter(Boolean);
						Game.isGuoZhan = cardList.includes(1150);
						Game.isDouDiZhu = cardList.includes(13005);
						Game.isShanHeTu = cardList.includes(20100);
						Game.resetConfigHandCards();
						tracker.initTrackerDeck(paidui);
					}
					break;
				case "SmsgGameSetCharacter":
					if (Game.isRecord && Game.myID === void 0 && msg.Infos.length == 1 && (Game.isDouDiZhu || Game.isShanHeTu)) tracker.setTrackerMySeatID(msg.Infos[0].SeatID);
					msg.Infos.forEach(({ SeatID, CharacterID }) => {
						Game.setGeneral(SeatID, CharacterID);
					});
					break;
				case "GsCGuoZhanSetCharacter":
					msg.GeneralData?.forEach(({ index, cardID }) => {
						Game.setGeneral(SeatID, cardID, index);
					});
					break;
				case "MsgGameTurnNtf":
					handleGameTurn(msg);
					break;
				case "GsCGamephaseNtf":
					handleGamePhase(msg);
					break;
				case "GsCUpdateRoleDataExNtf":
					handleUpdateRoleDataExNtf(msg);
					break;
				case "GsCUpdateHpNtf": break;
				case "GsCTriggerSpellNew":
					handleTriggerSpellNew(msg);
					break;
				case "decodeClientGetCardInfoResp": break;
				case "ClientHappyGetFriendHandcardRep": break;
				case "MsgNtfUseCardType":
					handleUseCard(msg);
					break;
				case "PubGsCUseCard":
					if (msg.isSend === 1) break;
					handleUseCard(msg);
					break;
				case "PubGsCUseSpell":
					handleUseSpell(msg);
					break;
				case "GsCRoleOptTargetNtf":
					handleRoleOptTargetNtf(msg);
					break;
				case "CGsRoleSpellOptRep":
					handleRoleSpellOptRep(msg);
					break;
				case "PubGsCMoveCard":
					handleMoveCard(msg);
					break;
				case "decodeGameDealPileTopCardList": break;
				case "CClientGameRewardPointNTF":
					handleKillEffect(msg);
					break;
				case "ClientGeneralSkinRep":
					handleGeneralSkin(msg);
					break;
				case "ClientUserbaseinfoRep":
				case "ClientUserdetailRep":
					handleUserProfileSkin(msg);
					break;
				case "ClientTableinfoRep":
					handleTableInfo();
					break;
				case "ClientModifyTblsetingNtf": break;
				case "ClientChestOpenReplaceInfoNtf":
					handlePackageOpened();
					break;
				case "decodeServerGeneralWishPoolDataResp":
					handleGeneralWishPool(ProtoObj);
					break;
				case "decodeServerSkinWishPoolDataResp":
					handleSkinWishPool(ProtoObj);
					break;
				default: break;
			}
		} catch (e) {
			console.error(e);
		}
	}
	var ERROR_KEY = "XC_LAST_ERROR";
	function formatErrorTime() {
		return new Date().toLocaleString();
	}
	function parseStack(stack = "") {
		const match = String(stack || "").match(/(\d+):(\d+)/);
		if (!match) return {
			line: "",
			column: ""
		};
		return {
			line: match[1],
			column: match[2]
		};
	}
	function buildRecord(error, source = "unknown", extra = {}) {
		const msg = error?.message || error?.reason?.message || error?.reason || error || "未知错误";
		const stack = error?.stack || error?.reason?.stack || "";
		const { line, column } = parseStack(stack);
		return {
			time: formatErrorTime(),
			source,
			message: String(msg),
			stack: String(stack || ""),
			line,
			column,
			href: location.href,
			...extra
		};
	}
	function saveRecord(record) {
		try {
			localStorage.setItem(ERROR_KEY, JSON.stringify(record));
		} catch (e) {
			console.info("[error-notifier] save failed", e);
		}
	}
	function notifyScriptError(error, source = "unknown", extra = {}) {
		const record = buildRecord(error, source, extra);
		saveRecord(record);
		window.__XC_LAST_ERROR__ = record;
		return record;
	}
	console.info("%c三国杀小抄", "font-weight: bold; color: white; background-color: #525288; padding: 1px 4px; border-radius: 4px;");
	window._SGSMODULE = [];
	var sgsConsoleLog = function(...args) {
		const msg = args[0];
		if (window._debug && msg != null && typeof msg === "object" && msg.className !== "decodeSSCChatmsgNtf") console.info(...args);
		window._SGSMODULE.forEach((fn) => fn?.(...args));
	};
	var originalConsole = window.console;
	window.console = new Proxy(originalConsole, { set(target, prop, value, receiver) {
		if (prop === "log") return true;
		return Reflect.set(target, prop, value, receiver);
	} });
	Object.defineProperty(originalConsole, "log", {
		value: sgsConsoleLog,
		writable: true,
		configurable: true,
		enumerable: true
	});
	function main() {
		const args = Array.prototype.slice.call(arguments);
		try {
			if (args[0] === "INIT") return Init();
			return logic(args[args.length - 1]);
		} catch (e) {
			console.error(e.message);
			console.error(e.stack);
			notifyScriptError(e, `main.${args[0] || "logic"}`);
		}
	}
	main("INIT").then((ready) => {
		if (ready) window._SGSMODULE.push(main);
	}).catch((error) => {
		console.error("[INIT] 初始化失败:", error);
		notifyScriptError(error, "main.INIT");
	});
})();
