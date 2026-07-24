#!/usr/bin/env python3
"""
Repository Inline Translation - Final Version
Directly translates Chinese text to English in source code files.
"""

import re
from pathlib import Path

# Build translation catalog from en.json
CATALOG_PATH = '/workspace/frontend-enterprise/src/i18n/en.json'

translations = {}
with open(CATALOG_PATH, 'r', encoding='utf-8') as f:
    for line in f:
        # Match: "key": "value"
        match = re.match(r'\s*"(.+?)":\s*"(.+?)"', line)
        if match:
            key, value = match.groups()
            # Unescape quotes
            key = key.replace('\\"', '"').replace('\\n', '\n')
            value = value.replace('\\"', '"').replace('\\n', '\n')
            translations[key] = value

print(f"Loaded {len(translations)} translations")

CHINESE_PATTERN = re.compile(r'[\u4e00-\u9fff]+')

def translate_text(text):
    """Translate text using the catalog."""
    if not CHINESE_PATTERN.search(text):
        return text
    
    # Try exact match first
    if text in translations:
        return translations[text]
    
    # Try to find longest matching substring
    best_match = None
    best_len = 0
    for zh in translations.keys():
        if zh in text and len(zh) > best_len:
            best_match = zh
            best_len = len(zh)
    
    if best_match:
        return text.replace(best_match, translations[best_match])
    
    return text

def process_file(file_path):
    """Process a file for inline translation."""
    try:
        with open(file_path, 'r', encoding='utf-8') as f:
            lines = f.readlines()
        
        modified = False
        new_lines = []
        
        for line in lines:
            original_line = line
            
            # Find all string literals (double quotes, single quotes, backticks)
            # Pattern for double-quoted strings
            for match in re.finditer(r'"([^"\\]*(?:\\.[^"\\]*)*)"', line):
                text = match.group(1)
                if CHINESE_PATTERN.search(text):
                    translated = translate_text(text)
                    if translated != text:
                        line = line.replace(f'"{text}"', f'"{translated}"', 1)
                        modified = True
            
            # Pattern for single-quoted strings  
            for match in re.finditer(r"'([^'\\]*(?:\\.[^'\\]*)*)'", line):
                text = match.group(1)
                if CHINESE_PATTERN.search(text):
                    translated = translate_text(text)
                    if translated != text:
                        line = line.replace(f"'{text}'", f"'{translated}'", 1)
                        modified = True
            
            # Pattern for template literals (backticks)
            for match in re.finditer(r'`([^`\\]*(?:\\.[^`\\]*)*)`', line):
                text = match.group(1)
                if CHINESE_PATTERN.search(text):
                    translated = translate_text(text)
                    if translated != text:
                        line = line.replace(f'`{text}`', f'`{translated}`', 1)
                        modified = True
            
            # Handle JSX text content (>Chinese<)
            for match in re.finditer(r'>([^<>]*?[\u4e00-\u9fff][^<>]*?)<', line):
                text = match.group(1)
                if text.strip() in translations:
                    translated = translations[text.strip()]
                    # Preserve whitespace
                    leading = text[:len(text) - len(text.lstrip())]
                    trailing = text[len(text.rstrip()):]
                    line = line.replace(f'>{text}<', f'>{leading}{translated}{trailing}<', 1)
                    modified = True
            
            new_lines.append(line)
        
        if modified:
            with open(file_path, 'w', encoding='utf-8') as f:
                f.writelines(new_lines)
            return True
        
        return False
    
    except Exception as e:
        print(f"Error processing {file_path}: {e}")
        return False

def main():
    root_dir = Path('/workspace/frontend-enterprise/src')
    
    files_processed = 0
    files_modified = 0
    
    for ext in ['.tsx', '.ts', '.js', '.jsx']:
        for file_path in root_dir.rglob(f'*{ext}'):
            if 'node_modules' in str(file_path):
                continue
            
            files_processed += 1
            if process_file(file_path):
                files_modified += 1
                rel_path = file_path.relative_to(root_dir)
                print(f"✓ {rel_path}")
    
    print(f"\n{'='*50}")
    print(f"Translation Complete!")
    print(f"Files processed: {files_processed}")
    print(f"Files modified: {files_modified}")
    print(f"{'='*50}")

if __name__ == '__main__':
    main()
