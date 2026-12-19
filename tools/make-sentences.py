#!/usr/bin/env python3
"""產生「句子學習」題庫 data/sentence/{basic,mid,high}.json（填空式句型文法題）。
用法：python3 tools/make-sentences.py
每個句型一個範本＋單字庫，所以同一種句型會出很多不同的句子，適合反覆練習。
gloss：畫面上顯示的中文註解。初階全部附，中階只附 HARD 裡的難字，高階不附。"""
import json, random, re, itertools, os
random.seed(11)
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))

ZH = {  # 單字 → 中文
 'happy':'開心','sad':'難過','tall':'高','small':'小','big':'大','hungry':'餓','tired':'累','cold':'冷','hot':'熱','nice':'好','kind':'親切',
 'cat':'貓','dog':'狗','bird':'鳥','fish':'魚','rabbit':'兔子','turtle':'烏龜','apple':'蘋果','egg':'蛋','orange':'柳橙','umbrella':'雨傘','ant':'螞蟻','elephant':'大象',
 'book':'書','ball':'球','bag':'書包','pen':'筆','cake':'蛋糕','milk':'牛奶','teacher':'老師','student':'學生','doctor':'醫生','mom':'媽媽','dad':'爸爸','friend':'朋友','boy':'男孩','girl':'女孩',
 'run':'跑','jump':'跳','swim':'游泳','fly':'飛','sing':'唱歌','read':'讀','eat':'吃','drink':'喝','play':'玩','like':'喜歡','have':'有','go':'去','school':'學校','park':'公園','home':'家','bed':'床',
 'water':'水','rice':'飯','bread':'麵包','fast':'快','slow':'慢','tomorrow':'明天','yesterday':'昨天','today':'今天','now':'現在','every':'每個','morning':'早上','night':'晚上',
 'homework':'功課','lunch':'午餐','movie':'電影','story':'故事','picture':'圖畫','letter':'信','window':'窗戶','door':'門','garden':'花園','flower':'花','tree':'樹','river':'河','mountain':'山',
 'library':'圖書館','hospital':'醫院','kitchen':'廚房','weather':'天氣','holiday':'假期','exam':'考試','project':'專題報告','museum':'博物館','bridge':'橋','beautiful':'美麗','difficult':'困難','important':'重要',
 'dangerous':'危險','delicious':'美味','expensive':'昂貴','interesting':'有趣','careful':'小心的','quickly':'很快地','usually':'通常','already':'已經','never':'從來沒有','yet':'還','finish':'完成','build':'建造',
 'write':'寫','paint':'畫','visit':'拜訪','invite':'邀請','borrow':'借','teach':'教','learn':'學','cook':'煮','clean':'打掃','wash':'洗','buy':'買','make':'做','see':'看見','hear':'聽見','know':'知道','win':'贏',
 'rain':'下雨','snow':'下雪','study':'讀書','travel':'旅行','practice':'練習','arrive':'抵達','miss':'錯過','bus':'公車','train':'火車','team':'隊伍','neighbor':'鄰居','lesson':'課','prize':'獎品','festival':'節日'}
HARD = set('library hospital weather holiday exam project museum bridge beautiful difficult important dangerous delicious expensive interesting careful quickly usually already never yet finish build invite borrow practice arrive miss neighbor festival prize travel'.split())

def toks(s): return re.findall(r"[A-Za-z']+", s)
def gloss_for(tier, sentence):
    if tier == 'high': return []
    seen, out = set(), []
    for t in toks(sentence):
        w = t.lower()
        if w in ZH and w not in seen and (tier == 'basic' or w in HARD):
            seen.add(w); out.append({'w': t, 'zh': ZH[w]})
    return out

OUT = {}
def explain(sent, ans, full):
    """依句型寫一段真正的中文說明（為什麼選這個答案）。"""
    w = toks(sent); first = w[0]; fl = first.lower()
    if ans in ('am','is','are') and w.index('___') == 1 if '___' in w else False: pass
    if ans in ('am', 'is', 'are') and sent.startswith(first + ' ___'):
        if ans == 'am': return f'主詞是 I（我），要搭配 am。'
        if ans == 'is': return f'主詞是 {first}，只有一個人或一個東西，要用 is。'
        return f'主詞是 {first}，是「你」或不只一個人，要用 are。'
    if first in ('This','That','These','Those'):
        return f'{first} 指的是{"一個東西，所以用 is" if ans=="is" else "很多個東西，所以用 are"}。'
    if ans in ('a','an'):
        noun = w[-1]
        return f'{noun} 的第一個音是{"母音（a、e、i、o、u）" if ans=="an" else "子音"}，前面要用 {ans}。'
    if sent.startswith('I have three'):
        return f'有 three（三個），數量不只一個，名詞要變複數；fish 的單數和複數長得一樣。'
    if ans in ('like','likes','have','has'):
        sub = first
        if ans in ('likes','has'): return f'主詞 {sub} 是第三人稱單數（他、她、一個人），動詞要加 s：{ans}。'
        return f'主詞 {sub} 是 I、you、we、they（或複數），動詞用原形：{ans}。'
    if ' can ___' in sent: return f'can 的後面，動詞要用原形，不加 s，也不加 ing。'
    if ' now.' in sent and ans.endswith('ing'): return f'前面有 am／is／are，表示「正在做」，動詞要用「動詞加 ing」：{ans}。'
    if sent.startswith('Yesterday'): return f'Yesterday（昨天）是過去的事，動詞要用過去式：{ans}。'
    if ans in ('Do','Does') and sent.startswith('___'): return f'問句開頭，主詞是 he、she 或一個人時用 Does；I、you、we、they 或很多人用 Do。這句用 {ans}。'
    if sent.startswith('There ___'): return f'There {ans} 後面是{"一個東西或不可數的東西，用 is" if ans=="is" else "很多個東西，用 are"}。'
    if ' than ' in sent: return f'句子裡有 than（比），前面的形容詞要用「比較級」：{ans}。'
    if ' already ' in sent: return f'have／has 加 already，是「完成式」，後面的動詞要用過去分詞：{ans}。'
    if ' will ___' in sent: return f'will（將會）後面的動詞用原形：{ans}。'
    if ' was ___' in sent: return f'「被…」的句子是被動式：was 後面要用過去分詞：{ans}。'
    if ans in ('who','which'): return f'關係代名詞：說明「人」用 who，說明「東西或動物」用 which。這裡用 {ans}。'
    if ' in ___' in sent or ' ___ English' in sent or ans.endswith('ing'): return f'enjoy 或介系詞（如 in）的後面，動詞要加 ing：{ans}。'
    if sent.startswith('If '):
        return 'If 後面是「可能發生的事」，結果用 will；如果是「不太可能、想像的事」，結果用 would。這句用 ' + ans + '。'
    if ans in ('for','since'): return f'{ans} 的用法：for 接「一段時間」（three years），since 接「開始的時間點」（Monday、2020）。'
    if ans in ('in','on','at'): return f'in 用在月份、早上晚上；on 用在星期、有日期的日子；at 用在幾點或 night。這句用 {ans}。'
    return ''

def add(tier, lv, sent, ans, wrong, say='選一選，空格裡要填哪一個？', full=None):
    """sent 含 ___；ans 正確答案；wrong 錯誤選項（2~3 個）。gloss 不含答案。"""
    opts = [ans] + [w for w in wrong if w != ans][:3]
    random.shuffle(opts)
    q = {'level': lv, 'type': 'choose', 'options': [{'text': o, 'lang': 'en'} for o in opts], 'answer': opts.index(ans),
         'prompt': sent, 'say': [['en', sent.replace('___', 'blank')], ['zh', '空格裡要填哪一個？']], 'why': (lambda f: f + ('\n' + explain(sent, ans, f) if explain(sent, ans, f) else ''))(full or sent.replace('___', ans))}
    f_, e_ = q['why'].split('\n') if '\n' in q['why'] else (q['why'], '')
    q['whySay'] = [['en', f_]] + ([['zh', e_]] if e_ else [])
    g = gloss_for(tier, sent)
    if g: q['gloss'] = g
    OUT.setdefault((tier, lv), {})[sent] = q

SUBJ_BE = [('I','am'),('You','are'),('He','is'),('She','is'),('It','is'),('We','are'),('They','are')]
ADJ = ['happy','sad','tall','small','hungry','tired','cold','hot','kind']
NOUN = ['cat','dog','bird','fish','rabbit','turtle','elephant','book','ball','cake']
ANI = ['cat','dog','bird','rabbit','turtle','fish']
NAMES = ['Tom','Amy','Mia','Ben','Lily','Jack']
V3 = {'eat':('eats','ate','eaten','eating'),'read':('reads','read','read','reading'),'play':('plays','played','played','playing'),'run':('runs','ran','run','running'),
      'write':('writes','wrote','written','writing'),'cook':('cooks','cooked','cooked','cooking'),'paint':('paints','painted','painted','painting'),'wash':('washes','washed','washed','washing'),
      'clean':('cleans','cleaned','cleaned','cleaning'),'make':('makes','made','made','making'),'see':('sees','saw','seen','seeing'),'buy':('buys','bought','bought','buying'),
      'learn':('learns','learned','learned','learning'),'build':('builds','built','built','building'),'visit':('visits','visited','visited','visiting'),'teach':('teaches','taught','taught','teaching')}
OBJ = {'eat':['an apple','an egg','bread','rice','a delicious cake'],'read':['an interesting book','a story','an important letter'],'play':['ball','in the park'],'run':['fast','in the park'],'write':['an important letter','a project'],
       'cook':['rice','a delicious lunch'],'paint':['a beautiful picture','a door'],'wash':['the bag','the window'],'clean':['the kitchen','the library'],'make':['a delicious cake','lunch'],'see':['a bird','a rabbit'],
       'buy':['an expensive bag','bread','milk'],'learn':['English','a story'],'build':['a bridge','a house'],'visit':['the museum','the library','the hospital'],'teach':['English','the class']}
def vo(v): return random.choice(OBJ[v])

# ===== 初階 =====
for s, b in SUBJ_BE:
    for a in ADJ: add('basic',1,f'{s} ___ {a}.', b, [x for x in ('am','is','are') if x != b])
for s, b in SUBJ_BE:
    for n in ('teacher','student','doctor','friend'):
        if s in ('I','You','He','She','It','We','They'):
            art = 'an' if n[0] in 'aeiou' else 'a'
            pl = s in ('We','They','You') and b == 'are'
            if not pl: add('basic',1,f'{s} ___ {art} {n}.', b, [x for x in ('am','is','are') if x != b])
for n in ['apple','egg','orange','umbrella','ant','elephant']: add('basic',2,f'I have ___ {n}.','an',['a','two','the'])
for n in ['cat','dog','book','ball','bag','pen','cake','bird']: add('basic',2,f'I have ___ {n}.','a',['an','two','is'])
for n in ANI: add('basic',2,f'I see two ___.', n+'s', [n, 'a '+n, n+'es'][:3]) if False else add('basic',2,f'I see two {n}s? ___'.replace('? ___','.')) if False else None
for n,pl in [('cat','cats'),('dog','dogs'),('bird','birds'),('book','books'),('ball','balls'),('apple','apples'),('egg','eggs'),('pen','pens'),('bag','bags'),('fish','fish')]:
    add('basic',2,f'There are three ___ in the box.' if False else f'I have three ___.', pl, [n, 'a '+n, n+'ing'] if n!='fish' else ['fishes','a fish','fishing'])
for s,w in [('This','is'),('That','is'),('These','are'),('Those','are')]:
    for n in ['book','ball','cat','dog']:
        nn = n+'s' if s in ('These','Those') else n
        add('basic',2,f'{s} ___ {"a "+nn if s in ("This","That") else nn}.', w, [x for x in ('is','are','am') if x != w])
for subj, yes in [('I','like'),('You','like'),('We','like'),('They','like'),('He','likes'),('She','likes'),('Tom','likes'),('Amy','likes')]:
    for f in ['milk','apples','cake','rice','bread']: add('basic',3,f'{subj} ___ {f}.', yes, ['like' if yes=='likes' else 'likes','liking','liked'])
for subj, h in [('I','have'),('You','have'),('They','have'),('He','has'),('She','has'),('Mia','has'),('Ben','has'),('We','have')]:
    for n in ['a cat','a dog','a ball','a bag']: add('basic',3,f'{subj} ___ {n}.', h, ['has' if h=='have' else 'have','having','am'])
for a in ['fly','swim','run','jump','sing']:
    for sb in ['Birds','Fish','Rabbits','I','She','Tom']:
        if (a=='fly' and sb in ('Fish',)) or (a=='swim' and sb in ('Birds','Rabbits')): continue
        add('basic',3,f'{sb} can ___.', a, [a+'s', a+'ing', 'to '+a])

# ===== 中階 =====
for s,b in [('I','am'),('He','is'),('She','is'),('We','are'),('They','are'),('The dog','is'),('The kids','are'),('Tom','is')]:
    for v in ['eat','read','play','write','cook','paint','wash','clean','make','see']:
        o = vo(v)
        if v=='run': continue
        add('mid',1,f'{s} {b} ___ {o} now.', V3[v][3], [V3[v][0], V3[v][1], v])
for s in ['I','You','We','They','Tom','Amy','The boy','My mom']:
    for v in V3:
        o = vo(v)
        add('mid',2,f'Yesterday {s if s in ("I",) or s[0].islower() else s[0].lower()+s[1:] if s in ("We","They","You") else s} ___ {o}.', V3[v][1], [V3[v][0], V3[v][3], v])
for s,d in [('I','Do'),('You','Do'),('They','Do'),('he','Does'),('she','Does'),('Tom','Does'),('your mom','Does'),('the kids','Do')]:
    for v in ['eat','read','play','cook','paint','wash','clean','buy','learn']:
        d2 = d
        add('mid',3,f'___ {s[0].lower()+s[1:] if s!="I" else s} {v} {vo(v)} every day?', d2, [x for x in ('Do','Does','Is','Are') if x!=d2][:3])
for n,pl in [('a book','is'),('a cat','is'),('an egg','is'),('two birds','are'),('three apples','are'),('many flowers','are'),('some milk','is'),('four dogs','are')]:
    for loc in ['in the garden','on the table','in my bag','near the river']: add('mid',3,f'There ___ {n} {loc}.', pl, [x for x in ('is','are','am') if x!=pl])
for a,c,sup in [('fast','faster','fastest'),('big','bigger','biggest'),('small','smaller','smallest'),('tall','taller','tallest'),('slow','slower','slowest'),('big','bigger','biggest')]:
    for x,y in [('A rabbit','a turtle'),('My dad','my brother'),('This tree','that tree'),('The bus','the train'),('An elephant','a dog')]:
        add('mid',3,f'{x} is ___ than {y}.', c, [a, sup, 'more '+a])

# ===== 高階 =====
for s,h in [('I','have'),('You','have'),('We','have'),('They','have'),('He','has'),('She','has'),('Tom','has'),('My mom','has')]:
    for v in ['write','see','make','buy','build','learn','visit','teach','read','eat']:
        add('high',1,f'{s} {h} already ___ {vo(v)}.', V3[v][2], [V3[v][1] if V3[v][1]!=V3[v][2] else V3[v][0], V3[v][3], v])
for s in ['I','She','They','Tom','We','The team']:
    for v in ['visit','learn','cook','buy','paint','build']:
        add('high',1,f'{s} will ___ {vo(v)} tomorrow.', v, [V3[v][0], V3[v][1], V3[v][3]])
for obj,v in [('The cake','make'),('The window','wash'),('The letter','write'),('The bridge','build'),('The door','paint'),('The kitchen','clean'),('The book','read'),('The picture','paint')]:
    for by in ['by Mom','by my sister','by the teacher','by Dad']:
        add('high',2,f'{obj} was ___ {by}.', V3[v][2], [V3[v][0], V3[v][3], v])
for noun,cl,rel,wr in [('The boy','lives next door','who','which'),('The girl','won the prize','who','whose'),('The bird','sings every morning','which','who'),('The book','is on the table','which','who'),('The man','teaches English','who','which'),('The dog','is under the bed','which','who')]:
    add('high',2,f'{noun} ___ {cl} is my friend.' if noun in ('The boy','The girl','The man') else f'{noun} ___ {cl} is mine.', rel, [wr,'whose','where'])
for who in ['Tom','Amy','my friend','my sister','the teacher']:
    for v in ['read','write','learn','visit','practice']:
        add('high',2,f'{who} is interested in ___ English.' if v in ('learn','practice') else f'{who} enjoys ___ {vo(v)}.', V3[v][3] if v in V3 else v+'ing', [v, V3[v][0] if v in V3 else v+'s', 'to '+v]) if v in V3 else None
for cond,res,w in [('it rains tomorrow','we will stay home','will'),('you study hard','you will pass the exam','will'),('I have time','I will visit the museum','will'),('he runs fast','he will win','will')]:
    add('high',3,f'If {cond}, {res.replace(" will "," ___ ")}.' if False else f'If {cond}, {res.split(" will ")[0]} ___ {res.split(" will ")[1]}.', 'will', ['would','did','was'])
for cond,res in [('I were a bird','I would fly everywhere'),('I had a lot of money','I would buy a big house'),('she knew the answer','she would tell us'),('it were sunny','we would go to the park')]:
    add('high',3,f'If {cond}, {res.split(" would ")[0]} ___ {res.split(" would ")[1]}.', 'would', ['will','can','did'])
for sub,v in [('He','has'),('She','has'),('They','have'),('We','have'),('I','have')]:
    for t,w,x in [('three years','for','since'),('2020','since','for'),('two hours','for','since'),('Monday','since','for'),('a long time','for','since'),('last year','since','for')]:
        add('high',3,f'{sub} {v} lived here ___ {t}.', w, [x,'during','at'])
for pre,ans,wr in [('in the morning','in',['on','at']),('on Sunday','on',['in','at']),('at 7 o\'clock','at',['in','on']),('in July','in',['on','at']),('on my birthday','on',['in','at']),('at night','at',['in','on'])]:
    for who in ['I get up','We have class','They go to school','She does her homework']:
        base = pre.split(' ',1)[1]
        add('high',3,f'{who} ___ {base}.', ans, wr+['by'])

NAMEMAP = {'basic':'初階','mid':'中階','high':'高階'}
for tier in ('basic','mid','high'):
    qs = []
    for lv in (1,2,3):
        pool = list(OUT.get((tier,lv),{}).values()); random.shuffle(pool)
        qs += pool[:40]
    p = os.path.join(ROOT,'data','sentence',f'{tier}.json')
    with open(p,'w') as f:
        f.write('{\n  "topic": "sentence",\n  "age": "%s",\n  "questions": [\n' % tier + ',\n'.join('    '+json.dumps(q,ensure_ascii=False) for q in qs) + '\n  ]\n}\n')
    print(tier, {lv: sum(1 for q in qs if q['level']==lv) for lv in (1,2,3)})
