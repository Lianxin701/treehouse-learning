# -*- coding: utf-8 -*-
"""
用 BreezyVoice 把遊戲要念的所有句子轉成音檔（在 Kaggle 免費 GPU 上跑）。

做法（詳細步驟見 README「產生語音音檔」）：
  1. 在 Kaggle 上傳一個 Dataset，裡面放：
       - 網站的 data/ 資料夾（整個）
       - （只有 VOICE = "mine" 才需要）voice.wav：5–15 秒、清楚、沒有背景雜音的錄音
     預設 VOICE = "example"，用 BreezyVoice 附的範本聲音，不用錄音。
  2. 開一個 Notebook，右邊 Settings 把 Accelerator 設成 GPU，Internet 打開，
     Add Input 加入剛剛的 Dataset。
  3. 把這整個檔案貼進一個 cell，改下面「設定」那一段，按執行。
  4. 跑完後，右邊 Output 會有 audio.zip，下載下來，
     解壓縮到網站的 assets/audio/ 資料夾（裡面會有 manifest.json 和很多 .mp3）。

會產生：
  /kaggle/working/audio/          所有 .mp3、manifest.json、review.html（試聽清單）
  /kaggle/working/audio.zip       上面那個資料夾壓縮檔
"""

# ======================= 設定 =======================
# 要模仿誰的聲音：
#   "example" = 用 BreezyVoice 附的範本聲音（不用自己錄音，Dataset 只要放 data/ 資料夾）
#   "mine"    = 用自己錄的 voice.wav（要放進 Dataset，並把下面 VOICE_TEXT 改成錄音裡說的話）
VOICE = "example"

# 只有 VOICE = "mine" 才需要：voice.wav 裡說的話（一字不差，越準確模仿得越像）
VOICE_TEXT = "請把這裡改成錄音裡說的話。"

# 英文單字要怎麼念：
#   "browser" = 交給孩子裝置上的瀏覽器英文語音（BreezyVoice 主要是中文模型）
#   "breezy"  = 也用 BreezyVoice 念（可以兩種都試試，比較看看）
ENGLISH = "browser"

# 只先做前幾句試聽看看（0 = 全部）
LIMIT = 0
# ===================================================

import csv
import glob
import hashlib
import html
import json
import os
import shutil
import subprocess
import sys

# BreezyVoice 官方 README 範例中，data/example.wav 對應的文字
EXAMPLE_TEXT = ("在密碼學中，加密是將明文資訊改變為難以讀取的密文內容，使之不可讀的方法。"
                "只有擁有解密方法的對象,經由解密過程才能將密文還原為正常可讀的內容。")

WORK = "/kaggle/working"
OUT = os.path.join(WORK, "audio")
WAV_DIR = os.path.join(WORK, "wav")
PROMPT_DIR = os.path.join(WORK, "prompt")
REPO = os.path.join(WORK, "BreezyVoice")


def sh(cmd, cwd=None):
    print("$", cmd)
    subprocess.run(cmd, shell=True, check=True, cwd=cwd)


# ---------- 1. 找到上傳的 data/ 和 voice.wav ----------
def find_inputs():
    # Dataset 上傳的（/kaggle/input），或直接解壓在筆記本裡的（/kaggle/working/site）
    hits = (glob.glob("/kaggle/input/**/voice-lines.json", recursive=True)
            + glob.glob("/kaggle/working/site/**/voice-lines.json", recursive=True))
    if not hits:
        sys.exit("找不到 data/voice-lines.json，請確認 Dataset 裡有網站的 data 資料夾。")
    data_dir = os.path.dirname(hits[0])
    if VOICE == "example":
        return data_dir, None
    wavs = glob.glob("/kaggle/input/**/voice.wav", recursive=True)
    if not wavs:
        sys.exit("找不到 voice.wav，請把錄音檔命名為 voice.wav 放進 Dataset（或把 VOICE 改回 \"example\"）。")
    return data_dir, wavs[0]


# ---------- 2. 收集所有要念的句子 ----------
def parts_of(say):
    """say 可以是字串，或 [["zh","..."],["en","..."]]"""
    if say is None:
        return []
    if isinstance(say, str):
        return [("zh", say)]
    return [(p[0], p[1]) for p in say if len(p) >= 2]


def collect(data_dir):
    lines = []  # [(lang, text)]

    def add(lang, text):
        text = str(text or "").strip()
        if text:
            lines.append((lang, text))

    with open(os.path.join(data_dir, "voice-lines.json"), encoding="utf-8") as f:
        fixed = json.load(f)
    for lang in ("zh", "en"):
        for t in fixed.get(lang, []):
            add(lang, t)

    for path in sorted(glob.glob(os.path.join(data_dir, "*", "*.json"))):
        with open(path, encoding="utf-8") as f:
            bank = json.load(f)
        for q in bank.get("questions", []):
            for lang, t in parts_of(q.get("say", q.get("prompt"))):
                add(lang, t)
            for pair in q.get("pairs", []):
                for item in pair:
                    if item.get("say"):
                        add(item.get("sayLang", "en"), item["say"])
    seen, out = set(), []
    for lang, t in lines:
        if lang == "en" and ENGLISH != "breezy":
            continue
        key = f"{lang}|{t}"
        if key not in seen:
            seen.add(key)
            out.append((lang, t))
    return out


# ---------- 3. 數字轉成國字念法（題目裡的 3、125 之類） ----------
DIG = "零一二三四五六七八九"


def num_zh(n):
    n = int(n)
    if n == 0:
        return "零"
    if n >= 10000:
        return str(n)
    units = [(1000, "千"), (100, "百"), (10, "十"), (1, "")]
    s, zero = "", False
    for u, name in units:
        d = n // u % 10
        if d:
            if zero and s:
                s += "零"
            s += ("兩" if d == 2 and u >= 100 else DIG[d]) + name  # 兩百、兩千
            zero = False
        elif s:
            zero = True
    if s.startswith("一十"):
        s = s[1:]
    return s


def apply_fixes(text, fixes):
    """voice-fixes.json：整句一樣就整句換；否則把句子裡出現的詞換成標了注音的版本（長的詞優先）"""
    import re
    if text in fixes:
        return fixes[text]
    keys = sorted((k for k in fixes if k and k in text), key=len, reverse=True)
    if not keys:
        return text
    pat = re.compile("|".join(re.escape(k) for k in keys))
    return pat.sub(lambda m: fixes[m.group()], text)


def speakable(text):
    import re
    return re.sub(r"\d+", lambda m: num_zh(m.group()), text)


# ---------- 主流程 ----------
def main():
    data_dir, voice = find_inputs()
    print("data:", data_dir, "\nvoice:", voice)

    fixes = {}
    fx = os.path.join(data_dir, "voice-fixes.json")
    if os.path.exists(fx):
        with open(fx, encoding="utf-8") as f:
            fixes = json.load(f).get("fixes", {})

    lines = collect(data_dir)
    if LIMIT:
        lines = lines[:LIMIT]
    print(f"一共 {len(lines)} 句")

    # 安裝 BreezyVoice（已經裝過就跳過）
    if not os.path.isdir(REPO):
        sh(f"git clone --recursive https://github.com/mtkresearch/BreezyVoice.git {REPO}")
    marker = os.path.join(REPO, ".installed")
    if not os.path.exists(marker):
        # requirements.txt 是為 Python 3.10 釘死的舊版本（Kaggle 的 Python 比較新）。
        # 只裝產生語音需要的套件、拿掉版本鎖定，沿用 Kaggle 內建的 torch；
        # ttsfrd 只有 3.10 版，沒有它程式會自動改用 WeTextProcessing。
        print("Python", sys.version.split()[0])
        skip = ("ttsfrd", "deepspeed", "gradio", "fastapi", "grpcio", "tensorboard",
                "torch", "torchaudio", "matplotlib", "networkx", "protobuf", "pydantic",
                "--extra-index-url")
        pkgs = []
        for line in open(os.path.join(REPO, "requirements.txt"), encoding="utf-8"):
            line = line.split(";")[0].strip()
            if not line or line.startswith("#"):
                continue
            name = line.split("==")[0].strip()
            if any(name.lower().startswith(s) or s in line for s in skip):
                continue
            pkgs.append(name)
        sh("pip uninstall -y onnxruntime || true")
        sh("pip install -q " + " ".join(pkgs))
        open(marker, "w").close()

    os.makedirs(PROMPT_DIR, exist_ok=True)
    os.makedirs(WAV_DIR, exist_ok=True)
    os.makedirs(OUT, exist_ok=True)
    if VOICE == "example":
        voice = os.path.join(REPO, "data", "example.wav")
        if not os.path.exists(voice):
            sys.exit("BreezyVoice 裡找不到 data/example.wav，請改用自己的錄音（VOICE = \"mine\"）。")
    prompt_text = EXAMPLE_TEXT if VOICE == "example" else VOICE_TEXT
    print("模仿的聲音：", voice)
    shutil.copy(voice, os.path.join(PROMPT_DIR, "voice.wav"))

    # 4. 產生 BreezyVoice 的 batch CSV（輸出檔名不含 .wav，它會自己加）
    names = {}
    csv_path = os.path.join(WORK, "lines.csv")
    with open(csv_path, "w", encoding="utf-8", newline="") as f:
        w = csv.writer(f)
        w.writerow(["speaker_prompt_audio_filename", "speaker_prompt_text_transcription",
                    "content_to_synthesize", "output_audio_filename"])
        for lang, text in lines:
            key = f"{lang}|{text}"
            name = hashlib.sha1(key.encode("utf-8")).hexdigest()[:12]
            names[key] = name
            content = apply_fixes(text, fixes)
            if lang == "zh":
                content = speakable(content)
            w.writerow(["voice", prompt_text, content, name])

    env = "PYTHONUTF8=1"
    sh(f"{env} python batch_inference.py --csv_file {csv_path} "
       f"--speaker_prompt_audio_folder {PROMPT_DIR} --output_audio_folder {WAV_DIR}", cwd=REPO)

    # 5. 轉成 mp3：去掉頭尾空白、音量拉平、單聲道 64kbps
    af = ("silenceremove=start_periods=1:start_threshold=-50dB,areverse,"
          "silenceremove=start_periods=1:start_threshold=-50dB,areverse,loudnorm=I=-18:TP=-2")
    files, missing = {}, []
    for key, name in names.items():
        src = os.path.join(WAV_DIR, name + ".wav")
        if not os.path.exists(src):
            missing.append(key)
            continue
        dst = os.path.join(OUT, name + ".mp3")
        subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-i", src, "-af", af,
                        "-ac", "1", "-ar", "24000", "-b:a", "64k", dst], check=True)
        files[key] = name + ".mp3"

    with open(os.path.join(OUT, "manifest.json"), "w", encoding="utf-8") as f:
        json.dump({"version": 1, "model": "MediaTek-Research/BreezyVoice-300M",
                   "files": files}, f, ensure_ascii=False, indent=1)

    # 6. 試聽清單：一句一句聽，念錯的字記下來寫進 data/voice-fixes.json
    rows = "\n".join(
        f"<tr><td>{html.escape(k.split('|', 1)[1])}</td><td>{k.split('|')[0]}</td>"
        f"<td><audio controls preload='none' src='{v}'></audio></td></tr>"
        for k, v in files.items())
    with open(os.path.join(OUT, "review.html"), "w", encoding="utf-8") as f:
        f.write("<!DOCTYPE html><meta charset='utf-8'><title>語音試聽</title>"
                "<style>body{font:18px sans-serif;margin:20px}td{padding:4px 10px;border-bottom:1px solid #ddd}</style>"
                f"<h1>語音試聽（{len(files)} 句）</h1><table>{rows}</table>")

    shutil.make_archive(os.path.join(WORK, "audio"), "zip", OUT)
    print(f"\n完成：{len(files)} 句有音檔，{len(missing)} 句失敗。")
    for k in missing[:30]:
        print("  失敗：", k)
    print("請到右邊 Output 下載 audio.zip，解壓縮到網站的 assets/audio/。")


main()
