extends SceneTree
## Run with Godot --path <isolated-game-project> --script <this-file> -- <outdir> <source-commit> <capture-date>.
## 新手指南用的實機算繪：六種卡型各一張正式卡面、遊戲預設卡背、骰盤上的六點骰子。
## 卡面與卡背用遊戲自己的 Card 場景和牌堆卡背做法；骰子用對戰中的 DiceRollPresenter 骰盤，只放大解析度。
## 背景 SubViewport、暫存玩家資料、關閉匿名回報；不改卡牌資源或玩家存檔。
const CARD_SCENE := preload("res://src/card/card.tscn")
const DICE := preload("res://src/fx/dice_roll_presenter.gd")
const SETTINGS := preload("res://src/settings/app_settings.gd")
const RELEASE := preload("res://src/release/release_info.gd")
const CARD_SIZE := Vector2i(768, 1152)
## 順序同網站卡型：從者、靈裝、伏印、秘術、瞬咒、結界。
const CARDS := ["knight", "equip_mithril_plate", "ward_thorn_sigil",
	"arcana_fireblast", "quick_void_rebuke", "domain_fairy_forest"]
const DICE_SCALE := 3
var directory: String
var captures: Array[Dictionary] = []
var errors: Array[String] = []


func _initialize() -> void:
	root.hide()
	create_timer(100).timeout.connect(func() -> void: push_error("Guide capture timeout"); quit(1))
	_run.call_deferred()


func _check(ok: bool, message: String) -> bool:
	if not ok:
		errors.append(message)
		push_error(message)
	return ok


func _card_stage() -> Array:
	var view := SubViewport.new()
	view.size = CARD_SIZE
	view.transparent_bg = true
	view.own_world_3d = true
	view.render_target_update_mode = SubViewport.UPDATE_ALWAYS
	root.add_child(view)
	var stage := Node3D.new()
	view.add_child(stage)
	# Same lighting and orthographic framing as tools/export_card_faces.gd.
	var environment := WorldEnvironment.new()
	environment.environment = Environment.new()
	environment.environment.background_mode = Environment.BG_COLOR
	environment.environment.background_color = Color(0, 0, 0, 0)
	environment.environment.ambient_light_source = Environment.AMBIENT_SOURCE_COLOR
	environment.environment.ambient_light_color = Color("c7cad4")
	environment.environment.ambient_light_energy = 0.8
	stage.add_child(environment)
	var sun := DirectionalLight3D.new()
	sun.rotation_degrees = Vector3(-45, -25, 0)
	stage.add_child(sun)
	var camera := Camera3D.new()
	camera.projection = Camera3D.PROJECTION_ORTHOGONAL
	camera.keep_aspect = Camera3D.KEEP_HEIGHT
	camera.size = 2.6
	stage.add_child(camera)
	camera.position = Vector3(0, 0, 20)
	camera.look_at(Vector3.ZERO)
	camera.current = true
	return [view, stage]


func _grab(view: SubViewport) -> Image:
	for frame in 8:
		await process_frame
	await RenderingServer.frame_post_draw
	return view.get_texture().get_image()


func _save(image: Image, slug: String, note: String, extra: Dictionary = {}) -> void:
	if not _check(image != null and not image.is_empty(), slug + " 有畫面"):
		return
	var used := image.get_used_rect()
	_check(used.size.x > image.get_width() / 3.0 and used.size.y > image.get_height() / 3.0, slug + " 畫面非空")
	_check(image.save_png(directory.path_join(slug + ".png")) == OK, slug + " PNG 寫入")
	var entry := {"slug": slug, "source": slug + ".png", "note": note}
	entry.merge(extra)
	captures.append(entry)
	print("Captured ", slug)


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
	SETTINGS.current().language = "zh_TW"
	SETTINGS.current().reduce_motion = true

	var parts := _card_stage()
	var view: SubViewport = parts[0]
	var stage: Node3D = parts[1]
	for id: String in CARDS:
		var data := load("res://data/cards/%s.tres" % id) as CardData
		if not _check(data != null, id + " 卡牌可載入"): continue
		var card := CARD_SCENE.instantiate() as Card
		stage.add_child(card)
		card.setup(data)
		_check((card.get_node("NameLabel") as Label3D).text == data.card_name, id + " 卡名正確")
		_check((card.get_node("CostLabel") as Label3D).text == str(data.cost), id + " 卡費正確")
		_save(await _grab(view), "face-" + id,
			RELEASE.VERSION + " 正式卡面，遊戲 Card 場景實際算繪。",
			{"card": id, "name": data.card_name, "cost": data.cost, "atk": data.atk, "hp": data.hp})
		card.queue_free()
		await process_frame

	# Face-down cards use the same back texture and world size as the deck and hidden wards.
	var back := Sprite3D.new()
	back.texture = Card.make_back_texture()
	back.pixel_size = 1.6 / float(back.texture.get_width())
	back.texture_filter = BaseMaterial3D.TEXTURE_FILTER_NEAREST
	stage.add_child(back)
	_save(await _grab(view), "card-back", RELEASE.VERSION + " 遊戲預設卡背，與牌堆和蓋放伏印相同。")
	view.queue_free()

	var holder := SubViewport.new()
	holder.size = Vector2i(320, 240)
	holder.render_target_update_mode = SubViewport.UPDATE_ALWAYS
	root.add_child(holder)
	var presenter := DICE.new()
	holder.add_child(presenter)
	await process_frame
	var world: SubViewport = presenter.viewport
	world.size = Vector2i(240, 122) * DICE_SCALE
	presenter.show_original(6)
	world.render_target_update_mode = SubViewport.UPDATE_ALWAYS
	_save(await _grab(world), "dice-six",
		RELEASE.VERSION + " 對戰骰盤（DiceRollPresenter）停在六點；畫面放大 %d 倍算繪，未後製。" % DICE_SCALE)
	holder.queue_free()

	var file := FileAccess.open(directory.path_join("guide-manifest.json"), FileAccess.WRITE)
	file.store_string(JSON.stringify({"sourceVersion": RELEASE.VERSION, "sourceCommit": args[1],
		"capturedOn": args[2], "renderer": RenderingServer.get_current_rendering_method(),
		"platform": OS.get_name(), "errors": errors, "captures": captures}, "\t") + "\n")
	file.close()
	await process_frame
	quit.call_deferred(0 if errors.is_empty() else 1)
