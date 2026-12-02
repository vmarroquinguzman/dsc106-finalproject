"""Restore the saved Sunny San Diego story design onto the current project."""
from pathlib import Path
import re, sys, shutil, datetime

root = Path(sys.argv[1]).expanduser().resolve() if len(sys.argv)>1 else Path.cwd()
templates = Path(__file__).resolve().parent / 'templates'

def read(path):
    return path.read_text(encoding='utf-8-sig')

def section(text, key, attr='id'):
    pattern = rf'<section\b(?=[^>]*\b{attr}=["\']{re.escape(key)}["\'])[^>]*>.*?</section\s*>'
    matches = list(re.finditer(pattern,text,re.S))
    if len(matches)!=1 or re.search(r'<section\b',matches[0].group()[8:]):
        raise ValueError(f'Expected one non-nested section: {key}')
    return matches[0]

def replace_section(text, key, attr='id'):
    m=section(text,key,attr)
    return text[:m.start()]+section(old_html,key,attr).group()+text[m.end():]

try:
    html=read(root/'index.html'); css=read(root/'style.css'); globe=read(root/'globe.js')
    old_html=read(templates/'index.html'); old_css=read(templates/'style.css'); old_globe=read(templates/'globe.js')
    if any(re.search(r'(?m)^<<<<<<< |^>>>>>>> ',s) for s in (html,css,globe)):
        raise ValueError('Unresolved merge conflicts. Finish the reset first.')
    if 'co2-quiz.js' not in html or 'co2-guess-form' not in html or not (root/'co2-quiz.js').exists():
        raise ValueError('The current teammate CO2 quiz was not found. No files changed.')
    marker=re.search(r'/\*[^*]*CONCLUSION: CO2 GUESSING VISUALIZATION[^*]*\*/',css,re.I)
    if not marker:
        raise ValueError('Could not locate the teammate CO2 CSS block. No files changed.')
    # Keep the latest conclusion and all later CSS verbatim.
    new_css=old_css.rstrip()+'\n\n'+css[marker.start():]
    # Keep current page outside of the story sections being restored.
    new_html=html
    for key in ('title-screen','globe-story','san-diego-story'):
        new_html=replace_section(new_html,key)
    if 'class="sunrise-transition"' in new_html:
        new_html=replace_section(new_html,'sunrise-transition','class')
    else:
        new_html,n=re.subn(r'<div\b[^>]*class="global-local-transition"[^>]*>\s*</div>',lambda _:section(old_html,'sunrise-transition','class').group(),new_html)
        if n!=1: raise ValueError('Could not locate original global-local transition.')
    if 'class="personal-transition"' not in new_html and 'id="prediction-story"' not in new_html:
        m=section(new_html,'zip-story')
        insert=section(old_html,'personal-transition','class').group()+'\n\n'+section(old_html,'prediction-story').group()+'\n\n'
        new_html=new_html[:m.start()]+insert+new_html[m.start():]
    else:
        raise ValueError('Prediction or personal transition already present; refusing to duplicate it.')
    if 'src="prediction.js"' not in new_html:
        new_html=re.sub(r'</head>', '  <script defer src="prediction.js"></script>\n</head>',new_html,count=1)
    new_html=new_html.replace('Different emissions pathways lead to different futures.','Different emissions pathways. Different futures.').replace('your</em>neighborhood','your</em> neighborhood')
    # Keep current globe implementation, replace only the earlier narrative and add progress after year declaration.
    stages=r'const storyStages\s*=\s*\[.*?\];'
    saved_stages=re.search(stages,old_globe,re.S).group()
    new_globe,n=re.subn(stages,lambda _:saved_stages,globe,count=1,flags=re.S)
    if n!=1: raise ValueError('Could not locate globe storyStages.')
    if 'globe-progress-fill' not in new_globe:
        progress=re.search(r"  const progressFill = document.querySelector\('#globe-progress-fill'\);.*?\n  }",old_globe,re.S).group()
        m=re.search(r'(?m)^\s*yearLabel\.textContent\s*=',new_globe)
        if not m: raise ValueError('Could not locate globe year label.')
        new_globe=new_globe[:m.start()]+'\n'+progress+'\n'+new_globe[m.start():]
    new_globe=new_globe.replace("context.fillStyle = '#0c1c2c';", "context.fillStyle = '#0d1d2c';")
    for key in ('climate-explorer','regional-comparison','climate-conclusion'):
        assert section(html,key).group()==section(new_html,key).group(), f'{key} unexpectedly changed'
    assert new_html[new_html.index('<footer'):]==html[html.index('<footer'):], 'Footer unexpectedly changed'
    backup=root.parent/(root.name+'-backup-'+datetime.datetime.now().strftime('%Y%m%d-%H%M%S'))
    backup.mkdir()
    for name in ('index.html','style.css','globe.js','prediction.js'):
        if (root/name).exists(): shutil.copy2(root/name,backup/name)
    for name,data in [('index.html',new_html),('style.css',new_css),('globe.js',new_globe),('prediction.js',read(templates/'prediction.js'))]:
        (root/name).write_text(data,encoding='utf-8')
    print('Restored storytelling files. Backup:',backup)
    print('The map, regional chart, conclusion, footer and CO2 script were preserved in HTML. Test Live Server before committing.')
except (OSError,ValueError,AssertionError,AttributeError) as error:
    sys.exit('Restoration stopped: '+str(error))
