import io

# 1. the title reads exactly like the owner's words
p = 'app/js/lang-ar.js'
s = io.open(p, encoding='utf-8').read()
old = '    "Adaptive Picture": "صورة تكيّفية",'
new = '    "Adaptive Picture": "الصورة التكيفية",'
assert old in s, 'ar title'
s = s.replace(old, new, 1)
io.open(p, 'w', encoding='utf-8').write(s)

# 2. the screenshot harness should see the extra dictionary too, like the real i18n does
p = 'tests/cc-shot.html'
t = io.open(p, encoding='utf-8').read()
old2 = '''<script src="js/lang-ar.js"></script>'''
new2 = '''<script src="js/lang-ar.js"></script><script>window.APL_LANG_AR=Object.assign({},window.APL_LANG_AR,window.APL_LANG_AR_EXTRA||{});</script>'''
assert old2 in t, 'harness script tag'
t = t.replace(old2, new2, 1)
io.open(p, 'w', encoding='utf-8').write(t)
print('Arabic title aligned and the harness now merges the extra dictionary')
