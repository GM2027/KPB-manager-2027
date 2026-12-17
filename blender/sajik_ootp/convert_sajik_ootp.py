"""
KBO GM 2027 — 사용자 제공 부산 사직야구장 모델(OOTP 'Busan Sajik Baseball Stadium' OBJ)을 그대로 Blender 파일·게임 GLB 로 변환

  · 형상·재질·텍스처는 원본 그대로 (편집 없음)
  · 게임 좌표에 맞추려고 방향만 회전: 원본은 홈플레이트 = 원점, 1루선 = +X, 3루선 = +Y
    → Z 축으로 +45도 회전해 중견수 = +Y, 1루 = +X (glTF 내보내기 시 중견수 = -Z, 1 단위 = 1m)
  · 게임이 자체 그라운드를 그리므로 원본 그라운드(잔디·흙·라인·베이스·홈플레이트·투수판)는 'Field_' 이름으로 분리
    (게임에서 숨김 — Blender 파일에는 그대로 남음)

실행:
  blender -b --python convert_sajik_ootp.py -- --src "<OBJ 경로>" [--out <폴더>]
산출물: out/sajik_ootp_original.blend (원본 그대로 가져온 상태) · out/sajik_ootp.blend (게임 방향) · out/sajik_ootp_raw.glb
"""
import bpy
import math
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
args = {"src": None, "out": os.path.join(HERE, "out")}
i = 0
while i < len(argv):
    if argv[i] in ("--src", "--out"):
        args[argv[i][2:]] = argv[i + 1]; i += 2
    else:
        i += 1
if not args["src"]:
    args["src"] = os.path.join(os.path.expanduser("~"), "Downloads", "Busan Sajik Baseball Stadium", "Busan Sajik Baseball Stadium",
                               "Busan Sajik Baseball Stadium.obj")
os.makedirs(args["out"], exist_ok=True)

# 원본 그라운드 재질 → 게임에서 숨길 'Field_' 오브젝트로 분리
FIELD_MATS = {
    "Baseball_grass", "Groundcover_Sand_Smooth1", "home_plate1", "home_plate2", "pitchingrubber", "pitchingrubber1",
    "line_to_first_base_fresh_chalk_gravel_ready_nights_softball_game_46810295",
    "line_to_first_base_fresh_chalk_gravel_ready_nights_softball_game_1", "Material18", "image_qv", "Concrete5_day",
}

bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.wm.obj_import(filepath=args["src"])
objs = [o for o in bpy.data.objects if o.type == "MESH"]
# 텍스처를 .blend 안에 포함 (원본 폴더가 없어도 열림)
for img in bpy.data.images:
    if img.source == "FILE" and img.filepath and os.path.exists(bpy.path.abspath(img.filepath)):
        try:
            img.pack()
        except Exception:
            pass
bpy.ops.wm.save_as_mainfile(filepath=os.path.join(args["out"], "sajik_ootp_original.blend"), compress=True)

# 방향 맞춤 (+45도) · 적용
for o in objs:
    o.rotation_euler[2] += math.radians(45.0)
bpy.ops.object.select_all(action="DESELECT")
for o in objs:
    o.select_set(True)
bpy.context.view_layer.objects.active = objs[0]
bpy.ops.object.transform_apply(location=False, rotation=True, scale=True)

# 재질별 분리 → 오브젝트 이름 = 재질 이름 (그라운드는 Field_ 접두)
bpy.ops.object.mode_set(mode="EDIT")
bpy.ops.mesh.select_all(action="SELECT")
bpy.ops.mesh.separate(type="MATERIAL")
bpy.ops.object.mode_set(mode="OBJECT")
for o in [o for o in bpy.data.objects if o.type == "MESH"]:
    mn = o.data.materials[0].name if o.data.materials else "none"
    o.name = ("Field_" if mn in FIELD_MATS else "Sajik_") + mn
    o.data.name = o.name

bpy.ops.wm.save_as_mainfile(filepath=os.path.join(args["out"], "sajik_ootp.blend"), compress=True)
glb = os.path.join(args["out"], "sajik_ootp_raw.glb")
bpy.ops.export_scene.gltf(filepath=glb, export_format="GLB", export_yup=True, export_apply=True, export_lights=False, export_cameras=False)
print("[done]", glb, os.path.getsize(glb) // 1024, "KB", len([o for o in bpy.data.objects if o.type == "MESH"]), "objects")
