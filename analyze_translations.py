import os
import re
import json

def parse_js_dict(filepath):
    """Parses a JS dictionary file and returns a dict of {key: value}."""
    try:
        with open(filepath, 'r', encoding='utf-8') as f:
            content = f.read()
        
        # Remove comments
        content = re.sub(r'/\*[\s\S]*?\*/', '', content)
        content = re.sub(r'//.*', '', content)
        
        # Find the object content
        # Pattern: window.MDS.i18n.dicES = { ... };
        match = re.search(r'=\s*(\{[\s\S]*?\});', content)
        if not match:
            return None, "Could not find dictionary object"
        
        obj_str = match.group(1)
        
        pairs = {}
        # This regex handles "key": "value" with possible spaces and single/double quotes
        # It also handles escaped quotes inside the value.
        pattern = r'["\']([^"\']+)["\']\s*:\s*["\']((?:\\.|[^"\'])*)["\']'
        for key, value in re.findall(pattern, obj_str):
            pairs[key] = value
            
        return pairs, None
    except Exception as e:
        return None, str(e)

def analyze_i18n_dir(i18n_dir):
    files = [f for f in os.listdir(i18n_dir) if f.startswith('dic_') and f.endswith('.js')]
    dicts = {}
    errors = []
    
    for f in files:
        path = os.path.join(i18n_dir, f)
        lang = f.replace('dic_', '').replace('.js', '')
        data, err = parse_js_dict(path)
        if err:
            errors.append(f"{path}: {err}")
        else:
            dicts[lang] = data

    if not dicts:
        return None

    # We need a base language. Usually 'es' is the original.
    # If 'es' is not there, we'll just compare all against the first one we find.
    base_lang = 'es' if 'es' in dicts else (list(dicts.keys())[0] if dicts else None)
    
    if not base_lang:
        return None

    base_keys = set(dicts[base_lang].keys())
    
    untranslated = [] # {file: [keys]}
    badly_translated = [] # {file: [keys]}
    errors_found = [] # {file: [keys/errors]}

    # Heuristic for English words
    english_indicators = {'the', 'and', 'is', 'in', 'it', 'you', 'that', 'was', 'for', 'on', 'are', 'with', 'as', 'i', 'his', 'they', 'be', 'at', 'one', 'have', 'this', 'from', 'or', 'had', 'by', 'word', 'but', 'not', 'what', 'all', 'were', 'we', 'when', 'your', 'can', 'said', 'there', 'use', 'an', 'each', 'which', 'she', 'do', 'how', 'their', 'if', 'will', 'up', 'other', 'about', 'out', 'many', 'then', 'them', 'these', 'so', 'some', 'her', 'would', 'make', 'like', 'him', 'into', 'time', 'has', 'look', 'two', 'more', 'write', 'go', 'see', 'number', 'no', 'way', 'could', 'my', 'than', 'first', 'water', 'been', 'call', 'who', 'oil', 'its', 'now', 'find', 'long', 'down', 'day', 'did', 'get', 'come', 'made', 'may', 'part'}

    for lang, data in dicts.items():
        if lang == base_lang:
            continue
        
        file_untranslated = []
        file_badly = []
        
        for key in base_keys:
            val = data.get(key)
            
            # 1. Check Untranslated
            if val is None or val == "" or val == key:
                file_untranslated.append(key)
                continue
            
            # 2. Check Badly Translated (Heuristic)
            words = re.findall(r'\w+', val.lower())
            if words:
                eng_count = sum(1 for w in words if w in english_indicators)
                # If more than 50% of words are English indicators and it's not just a tiny phrase
                if eng_count / len(words) > 0.5 and len(words) > 2:
                    file_badly.append(f"{key} ('{val}')")

        if file_untranslated:
            untranslated.append({'file': f, 'keys': file_untranslated})
        if file_badly:
            badly_translated.append({'file': f, 'keys': file_badly})

    # If there were syntax errors in the files themselves
    if errors:
        for err in errors:
            errors_found.append(err)

    return {
        'dir': i18n_dir,
        'untranslated': untranslated,
        'badly_translated': badly_translated,
        'errors': errors_found
    }

def run_full_analysis(root_dir):
    all_results = []
    
    # Find all i18n directories
    for root, dirs, files in os.walk(root_dir):
        if 'i18n' in dirs:
            i18n_path = os.path.join(root, 'i18n')
            res = analyze_i18n_dir(i18n_path)
            if res:
                all_results.append(res)

    # Group results into the three requested blocks
    print("====================================================")
    print("REPORTE DE INCIDENCIAS DE TRADUCCIÓN")
    print("====================================================")

    print("\n### BLOQUE 1: NO TRADUCIDAS (o idénticas a la clave)")
    found_untranslated = False
    for res in all_results:
        if res['untranslated']:
            found_untranslated = True
            for item in res['untranslated']:
                print(f"- {res['dir']}/{item['file']}: {len(item['keys'])} incidencias ({', '.join(item['keys'][:10])}{'...' if len(item['keys']) > 10 else ''})")
    if not found_untranslated:
        print("Ninguna incidencia encontrada.")

    print("\n### BLOQUE 2: MAL TRADUCIDAS (posible inglés detectado)")
    found_badly = False
    for res in all_results:
        if res['badly_translated']:
            found_badly = True
            for item in res['badly_translated']:
                print(f"- {res['dir']}/{item['file']}: {len(item['keys'])} incidencias ({', '.join(item['keys'][:10])}{'...' if len(item['keys']) > 10 else ''})")
    if not found_badly:
        print("Ninguna incidencia encontrada.")

    print("\n### BLOQUE 3: CON ERRORES (sintaxis o archivos corruptos)")
    found_errors = False
    for res in all_results:
        if res['errors']:
            found_errors = True
            for err in res['errors']:
                print(f"- {err}")
    if not found_errors:
        print("Ninguna incidencia encontrada.")

if __name__ == "__main__":
    run_full_analysis(".")
