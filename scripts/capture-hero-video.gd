extends SceneTree
## Run with Godot --rendering-method forward_plus --fixed-fps 30 --audio-driver Dummy --path <isolated-game-project> --script <this-file> -- <outdir> <source-commit> <capture-date>.
## 官網首頁主視覺短片：森林展示配置的我方第 5 回合，用遊戲真實的拖曳輸入召喚槍兵、衝鋒擊倒弓箭手，
## 再讓劍士攻擊冰霜女巫、翻開對手蓋著的血棘伏陣；逐格存 1920×1080 PNG。
## 動作由腳本觸發，不是自然對局；--fixed-fps 讓每格固定前進 1/30 秒遊戲時間，畫面節奏跟電腦快慢無關。
## 背景 SubViewport、暫存玩家資料、關閉匿名回報；不改卡牌資源或玩家存檔。
const PROBE := preload("res://tests/card_stat_readability_review.gd")
const REVIEW := preload("res://tests/environment_art_review.gd")
const RELEASE := preload("res://src/release/release_info.gd")
const SIZE := Vector2i(1920, 1080)
## 遊戲以 1280×720 畫介面（project.godot 的 canvas_items 縮放），1920×1080 視窗會放大 1.5 倍。
## SubViewport 照樣縮放，橫幅、提示與攻血徽章才跟玩家看到的一樣大；腳本給的游標座標也在這個 1280×720 空間。
const UI_SIZE := Vector2i(1280, 720)
const FPS := 30
## 動作做完後再錄這麼多格：先停一下讓結果看得清楚，最後 0.5 秒由匯入腳本淡回第一格。
const HOLD_FRAMES := 36
const MAX_FRAMES := 8 * FPS
## [代號, 列, 畫面左起第幾路, 卡牌資源]。槍兵要召喚到我方前排左起第 2 路，那格留空。
const LAYOUT := [
	["knight", "player_front", 0, "knight"], ["swordsman", "player_front", 2, "swordsman"],
	["priest", "player_back", 3, "priest"], ["skeleton", "enemy_front", 0, "skeleton"],
	["archer", "enemy_front", 1, "archer"], ["witch", "enemy_front", 2, "frost_witch"],
	["lizard", "enemy_back", 3, "lizard_warrior"]]
## 手牌沒有瞬咒：同螢幕雙人模式下我方手上的瞬咒會自動否決對手的伏印。
const HAND := ["archer", "priest", "lancer", "arcana_fireblast", "equip_mithril_plate", "ward_thorn_sigil"]
## PNG 壓縮一張約 40–60 ms；三條執行緒才跟得上每秒 30 格，記憶體裡不會積一大串影格。
const SAVER_THREADS := 3
var surface: SubViewport
var manager: Node
var lanes := {}
var units := {}
var last_point := Vector2.ZERO
var guidance_timer := 0.0
var directory: String
var errors: Array[String] = []
var events: Array[Dictionary] = []
var frame := 0
var actions_done := false
var recording := false
var delta_range := Vector2(INF, -INF)
var savers: Array[Thread] = []
var save_queue: Array = []
var save_mutex := Mutex.new()
var save_signal := Semaphore.new()
var frame_usec: Array[int] = []
## --fixed-fps 會讓引擎略過 max_fps 限速，只好自己把每格補滿 1/30 秒真實時間。
var pacing := false
var pace_next := 0


func _initialize() -> void:
	root.hide()
	create_timer(300).timeout.connect(func() -> void: push_error("Hero video capture timeout"); quit(1))
	_run.call_deferred()


func _process(delta: float) -> bool:
	# 沒加 --fixed-fps 30 時每格的遊戲時間不固定，錄出來會忽快忽慢。只看錄影期間。
	if recording: delta_range = Vector2(minf(delta_range.x, delta), maxf(delta_range.y, delta))
	if pacing:
		var now := Time.get_ticks_usec()
		var start := maxi(pace_next, now)
		if start > now: OS.delay_usec(start - now)
		pace_next = start + 1_000_000 / FPS
	# 遊戲的 CardManager._process 每 0.2 秒刷新手牌可出亮框；擷取時它關著（免得真實游標蓋掉腳本的拖曳），這裡照樣刷新。
	if is_instance_valid(manager):
		guidance_timer -= delta
		if guidance_timer <= 0.0:
			guidance_timer = 0.2
			manager._refresh_turn_guidance()
	return false


func _check(ok: bool, message: String) -> bool:
	if not ok:
		errors.append(message)
		push_error(message)
	return ok


func _event(action: String) -> void:
	events.append({"frame": frame, "seconds": snappedf(frame / float(FPS), 0.01), "action": action})
	print("[frame %d] %s" % [frame, action])


## 讀回這一格後交給自己的存檔執行緒寫 PNG，主迴圈才能維持接近每格 1/30 秒的真實時間：
## 回合橫幅、傷害數字等有些表現用真實時間計時，錄影太慢或太快都會讓它們在片中變形。
## 不用 WorkerThreadPool：遊戲載入資源也排在那裡，PNG 壓縮塞滿它時主執行緒會等上兩秒多。
func _save_frame() -> void:
	frame_usec.append(Time.get_ticks_usec())
	var image := surface.get_texture().get_image()
	if frame == 0: _check(image.get_size() == SIZE, "影格尺寸是 1920×1080")
	if savers.is_empty():
		for index in SAVER_THREADS:
			var thread := Thread.new()
			thread.start(_saver_loop)
			savers.append(thread)
	save_mutex.lock()
	save_queue.append([image, directory.path_join("frame-%04d.png" % frame)])
	save_mutex.unlock()
	save_signal.post()
	frame += 1


## 存檔執行緒：依序取出影格寫 PNG；取到 null 就結束。
func _saver_loop() -> void:
	while true:
		save_signal.wait()
		save_mutex.lock()
		var job: Variant = save_queue.pop_front()
		save_mutex.unlock()
		if job == null: return
		(job[0] as Image).save_png(job[1])


func _finish_saves() -> Dictionary:
	for thread in savers:
		save_mutex.lock()
		save_queue.append(null)
		save_mutex.unlock()
		save_signal.post()
	for thread in savers: thread.wait_to_finish()
	for index in frame:
		var path := directory.path_join("frame-%04d.png" % index)
		if not _check(FileAccess.file_exists(path) and FileAccess.get_size(path) > 100_000, "影格 %d 寫入" % index): break
	var intervals: Array[float] = []
	for index in range(1, frame_usec.size()): intervals.append((frame_usec[index] - frame_usec[index - 1]) / 1000.0)
	var total := 0.0
	var slow: Array[Array] = []
	for index in intervals.size():
		total += intervals[index]
		if intervals[index] > 40.0: slow.append([index + 1, snappedf(intervals[index], 0.1)])
	return {"meanMs": snappedf(total / maxf(intervals.size(), 1), 0.1),
		"maxMs": snappedf(intervals.max() if intervals.size() else 0.0, 0.1), "framesOver40ms": slow.size(),
		"slowFrames": slow.slice(0, 20)}


func _run() -> void:
	var args := OS.get_cmdline_user_args()
	if args.size() != 3 or DisplayServer.get_name() == "headless": quit(2); return
	# Marketing captures must never open the player's real account or settings.
	if not OS.get_user_data_dir().contains("CodexUiChecks/"):
		push_error("Run this capture in an isolated CodexUiChecks project")
		quit(2)
		return
	directory = args[0]
	DirAccess.make_dir_recursive_absolute(directory)
	await process_frame
	root.get_node("AppSettings").anonymous_play_stats = false
	# 先完整排練一次不存檔：特效第一次出現要載入資源、編譯著色器，會卡住幾百毫秒到一秒多；
	# 正式那次重新載入牌桌，這些都已就緒，錄到的是玩家平常看到的順暢畫面。
	await _take(false)
	var timing := {}
	if errors.is_empty():
		await _take(true)
		timing = _finish_saves()
		print("Recorded %d frames; process delta %s; time_scale %s; wall time per frame %s" % [
			frame, delta_range, Engine.time_scale, timing])
		# 偶爾一格 40–90 ms 是特效第一次畫出時編譯管線；超過 150 ms 才會讓用真實時間計時的表現明顯走樣。
		_check(absf(float(timing.meanMs) - 1000.0 / FPS) < 2.0 and float(timing.maxMs) < 150.0,
			"錄影時每格真實時間接近 33.3 ms、沒有超過 150 ms 的卡頓（平均 %s、最長 %s）" % [timing.meanMs, timing.maxMs])
		_check(is_equal_approx(delta_range.x, 1.0 / FPS) and is_equal_approx(delta_range.y, 1.0 / FPS),
			"需要 --fixed-fps 30：錄影期間每格必須固定前進 1/30 秒")
		_check(actions_done, "腳本動作在 %d 格內做完" % MAX_FRAMES)
		_check(frame >= 6 * FPS and frame <= MAX_FRAMES, "短片長度 6–8 秒（實際 %d 格）" % frame)
	var file := FileAccess.open(directory.path_join("video-manifest.json"), FileAccess.WRITE)
	file.store_string(JSON.stringify({"sourceVersion": RELEASE.VERSION, "sourceCommit": args[1],
		"capturedOn": args[2], "renderer": RenderingServer.get_current_rendering_method(),
		"platform": OS.get_name(), "width": SIZE.x, "height": SIZE.y, "fps": FPS,
		"frameCount": frame, "framePattern": "frame-%04d.png", "posterFrame": 0,
		"note": RELEASE.VERSION + " 森林原生展示配置的實機錄影：出牌、攻擊與伏印反制由擷取腳本觸發，"
			+ "畫面與動畫是遊戲實際算繪；不是自然對局紀錄。",
		"wallTiming": timing, "events": events, "errors": errors}, "\t") + "\n")
	file.close()
	quit.call_deferred(0 if errors.is_empty() else 1)


## 載入一張新牌桌、佈置、演一輪；record 為 false 時只排練不存檔。
func _take(record: bool) -> void:
	surface = SubViewport.new()
	surface.size = SIZE
	surface.size_2d_override = UI_SIZE
	surface.size_2d_override_stretch = true
	surface.own_world_3d = true
	surface.gui_disable_input = true
	surface.render_target_update_mode = SubViewport.UPDATE_ALWAYS
	root.add_child(surface)
	var scene := await PROBE.prepare(self, PackedStringArray([
		"no-pointer", "arena=res://scenes/arena_forest.tscn"]))
	root.size = SIZE
	root.content_scale_size = SIZE
	scene.reparent(surface, false)
	# 搬進 SubViewport 時 SceneTree 會清掉 current_scene。傷害數字、斬擊、伏印翻牌等特效都掛在
	# current_scene 底下，沒指回來就會畫進隱藏的主視窗、錄不到；SubViewport 是 root 的直接子節點，可以當 current_scene。
	current_scene = surface
	surface.msaa_3d = root.msaa_3d
	surface.screen_space_aa = root.screen_space_aa
	var cm: Node = scene.get_node("CardManger")
	var bm: BattleManager = cm.battle_manager
	# 載入期間不能限速（prepare 有 30 秒真實時間上限）；載入完才把每格補滿 1/30 秒，
	# 遊戲時間和真實時間才會同步（回合橫幅、傷害數字有些用真實時間計時）。
	pacing = true
	await _stage(cm, bm)
	manager = cm
	# 讓佈置完的牌桌先穩定（立牌、伏印警示、手牌排版），第一格就是乾淨的 poster。
	await create_timer(2.0).timeout
	frame = 0
	events.clear()
	actions_done = false
	recording = record
	_perform(cm, bm)
	var held := 0
	while frame < MAX_FRAMES and held < HOLD_FRAMES:
		await RenderingServer.frame_post_draw
		if record: _save_frame()
		else: frame += 1
		if actions_done: held += 1
	recording = false
	manager = null
	pacing = false
	root.get_node("AudioDirector").set_context(&"silent")
	await REVIEW.cleanup(self, scene)
	surface.queue_free()
	await process_frame


## 佈置展示用的牌桌：我方第 5 回合、手上有槍兵；對手在冰霜女巫身上蓋了血棘伏陣（我方看不到是哪一隻）。
## 路線用畫面左到右排序，不靠卡槽在群組裡的順序。
func _stage(cm: Node, bm: BattleManager) -> void:
	cm._cancel_command()
	cm.mobile_input_enabled = false
	bm.active_side = "player"
	for group: String in ["player_front", "player_back", "enemy_front", "enemy_back"]:
		var slots: Array[CardSlot] = bm.slots_in_group(group)
		slots.sort_custom(func(a: CardSlot, b: CardSlot) -> bool:
			return cm.camera.unproject_position(a.global_position).x < cm.camera.unproject_position(b.global_position).x)
		_check(slots.size() == 4, group + " 有四格")
		lanes[group] = slots
	for placement: Array in LAYOUT:
		var unit := bm.spawn_unit(load("res://data/cards/%s.tres" % placement[3]), lanes[placement[1]][placement[2]])
		_check(unit != null, "展示從者 %s 上場" % placement[0])
		units[placement[0]] = unit
	var hand: Array[CardData] = []
	for id: String in HAND: hand.append(load("res://data/cards/%s.tres" % id))
	bm.hand_of("player").assign(hand)
	cm.player_hand.rebuild_from(bm.hand_of("player"), false)
	# 同螢幕雙人模式兩邊都算真人，守方手上有瞬咒會自動發動；拿掉才不會在片中途插進別的反制。
	var foe_hand: Array[CardData] = bm.hand_of("enemy")
	for cd: CardData in foe_hand.duplicate():
		if cd.card_type == CardData.CardType.QUICK: foe_hand.erase(cd)
	var ward: CardData = load("res://data/cards/ward_bloodthorn_array.tres")
	_check(bm.ward_target_valid(ward, units.witch, "enemy"), "血棘伏陣可以蓋在對手的冰霜女巫身上")
	bm.set_ward(ward, units.witch)
	bm.turn = 5
	bm.sides.player.mana_max = 6
	bm.sides.player.mana = 6
	bm.sides.player.temp_mana = 0
	bm._emit_state()
	await process_frame
	# 第 5 回合早就過了「你的回合」提示；佈置改回合數會讓它重播，收掉才是玩家出牌時看到的牌桌。
	cm.battle_ui.cancel_turn_banner()
	cm._refresh_turn_guidance()


## 依序用真實拖曳輸入出牌、攻擊，再攻擊踩到伏印；全部演完把 actions_done 設為 true。
func _perform(cm: Node, bm: BattleManager) -> void:
	await _frames(18)
	var lancer: Card = null
	for card: Card in cm.player_hand.cards:
		if card.data.resource_path.ends_with("/lancer.tres"): lancer = card
	var slot: CardSlot = lanes.player_front[1]
	var grab := _hand_point(cm, lancer)
	if not _check(grab.is_finite() and not cm.player_hand.presentation_busy(), "抓得到手牌裡的槍兵"):
		actions_done = true
		return
	_event("按住手牌【槍兵】")
	_button(cm, grab, true)
	await _glide(cm, grab, cm.camera.unproject_position(slot.global_position), 20)
	_check(cm.ui_state == cm.UiState.DRAGGING and cm.card_being_dragged == lancer, "拖曳中的是槍兵")
	await _hold(cm, 4)
	_button(cm, last_point, false)
	_event("放到前排空格召喚")
	if not await _until(func() -> bool: return slot.card_in_slot == lancer and not bm.action_busy, 45, "槍兵召喚到前排"):
		actions_done = true
		return
	await _frames(21)
	if not await _drag_attack(cm, bm, lancer, units.archer, "槍兵（衝鋒）攻擊對面的弓箭手"):
		actions_done = true
		return
	# 倒下的從者會被釋放；用 weakref 檢查，lambda 才不會抓著已釋放的節點。
	var archer_ref: WeakRef = weakref(units.archer)
	var archer_down := func() -> bool:
		var archer := archer_ref.get_ref() as Card
		return archer == null or not archer.is_on_board
	await _until(archer_down, 60, "弓箭手被擊倒")
	await _until(func() -> bool: return not bm.action_busy, 60, "第一次攻擊結算完")
	await _frames(18)
	var swordsman_ref: WeakRef = weakref(units.swordsman)
	if not await _drag_attack(cm, bm, units.swordsman, units.witch, "劍士攻擊冰霜女巫，踩到對手蓋著的伏印"):
		actions_done = true
		return
	await _until(func() -> bool: return bm.ward_count("enemy") == 0, 30, "血棘伏陣翻開")
	_event("血棘伏陣翻開：攻擊者受到 5 點傷害")
	await _until(func() -> bool: return swordsman_ref.get_ref() == null, 120, "劍士倒下")
	_event("劍士倒下")
	actions_done = true


func _frames(count: int) -> void:
	for index in count: await process_frame


## 等條件成立，最多等 limit 格；逾時記一筆錯誤。
func _until(condition: Callable, limit: int, message: String) -> bool:
	for index in limit:
		if condition.call(): return true
		await process_frame
	return _check(condition.call(), message)


func _button(cm: Node, point: Vector2, pressed: bool) -> void:
	var event := InputEventMouseButton.new()
	event.button_index = MOUSE_BUTTON_LEFT
	event.button_mask = MOUSE_BUTTON_MASK_LEFT if pressed else 0
	event.position = point
	event.global_position = point
	event.pressed = pressed
	last_point = point
	cm._input(event)


## 跟遊戲每格的 _process 一樣：游標移動後更新拖曳中的手牌或攻擊箭頭（擷取時 CardManager 的 _process 關著）。
func _move(cm: Node, point: Vector2) -> void:
	var event := InputEventMouseMotion.new()
	event.button_mask = MOUSE_BUTTON_MASK_LEFT
	event.position = point
	event.global_position = point
	event.relative = point - last_point
	last_point = point
	cm._input(event)
	if is_instance_valid(cm.card_being_dragged): cm._update_drag_at(point)


## 平滑移動游標：先加速再減速，像手拖過去。
func _glide(cm: Node, from: Vector2, to: Vector2, count: int) -> void:
	for index in range(1, count + 1):
		_move(cm, from.lerp(to, smoothstep(0.0, 1.0, index / float(count))))
		await process_frame


func _hold(cm: Node, count: int) -> void:
	for index in count:
		_move(cm, last_point)
		await process_frame


## 跟玩家一樣按住自己的從者拖到目標放開；按下後同一格就拉開，指令選單不會閃出來。
func _drag_attack(cm: Node, bm: BattleManager, attacker: Card, target: Card, action: String) -> bool:
	var from := _unit_point(cm, attacker)
	var to := _unit_point(cm, target)
	if not _check(from.is_finite() and to.is_finite(), "瞄得到 %s 的雙方" % action): return false
	_event(action)
	_button(cm, from, true)
	_move(cm, from + (to - from).normalized() * 16.0)
	await _glide(cm, last_point, to, 14)
	if not _check(cm._board_attack_dragging and cm.hovered_target == target, "攻擊箭頭鎖定目標（%s）" % action):
		return false
	await _hold(cm, 6)
	_button(cm, to, false)
	var attacker_ref: WeakRef = weakref(attacker)
	var started := func() -> bool:
		var unit := attacker_ref.get_ref() as Card
		return bm.action_busy or unit == null or unit.attacked_this_turn
	return await _until(started, 10, "放開後開始結算（%s）" % action)


func _hand_point(cm: Node, card: Card) -> Vector2:
	if card == null: return Vector2.INF
	var rect: Rect2 = cm.player_hand.projected_card_rect(card)
	for y: float in [0.35, 0.5, 0.25, 0.65]:
		for x: float in [0.5, 0.4, 0.6]:
			var point := rect.position + rect.size * Vector2(x, y)
			if Rect2(Vector2.ZERO, UI_SIZE).has_point(point) and cm._raycast_card_at(point) == card: return point
	return Vector2.INF


## 從者中心；被前排擋住時改用它看得到的攻血徽記（同遊戲測試的取點方式）。
func _unit_point(cm: Node, unit: Card) -> Vector2:
	var shapes := unit.find_children("*", "CollisionShape3D", true, false)
	var point: Vector2 = cm.camera.unproject_position((shapes[0] as Node3D).global_position)
	if cm._raycast_card_at(point) == unit: return point
	var stats := unit.get_node("BoardStats")
	for icon_name: String in ["_health_icon", "_attack_icon"]:
		point = (stats.get(icon_name) as TextureRect).get_global_rect().get_center()
		if cm._raycast_card_at(point) == unit: return point
	return Vector2.INF
