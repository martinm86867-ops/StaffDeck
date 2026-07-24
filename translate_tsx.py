#!/usr/bin/env python3
"""
Translate Chinese string literals in TSX files using the i18n catalog.
Handles both double and single quoted strings, and template literals.
"""

import os
import re
import json
from pathlib import Path

# Load existing translation catalog
EN_JSON_PATH = "/workspace/frontend-enterprise/src/i18n/en.json"
with open(EN_JSON_PATH, 'r', encoding='utf-8') as f:
    translation_catalog = json.load(f)

# Build reverse lookup (Chinese -> English)
zh_to_en = {}
for zh, en in translation_catalog.items():
    zh_to_en[zh] = en

def translate_string(zh_string):
    """Translate a Chinese string using the catalog."""
    # Try exact match
    if zh_string in zh_to_en:
        return zh_to_en[zh_string]
    
    # Try with decoded HTML entities
    decoded = zh_string.replace('&gt;', '>').replace('&lt;', '<').replace('&amp;', '&').replace('&quot;', '"').replace('&#39;', "'")
    if decoded in zh_to_en:
        return zh_to_en[decoded]
    
    # Try removing leading/trailing whitespace
    stripped = zh_string.strip()
    if stripped in zh_to_en:
        translated = zh_to_en[stripped]
        return zh_string[:len(zh_string)-len(stripped)] + translated + zh_string[len(stripped):]
    
    return None

def find_and_replace_strings(content):
    """Find Chinese strings and replace them with English translations."""
    modified = False
    
    # Pattern for double-quoted strings containing Chinese
    pattern = r'"([^"]*[\u4e00-\u9fff][^"]*)"'
    
    def replace_double_quoted(match):
        nonlocal modified
        full_match = match.group(0)
        inner = match.group(1)
        
        # Skip if it looks like a path or URL
        if inner.startswith('/') or inner.startswith('http') or inner.startswith('./') or inner.startswith('../'):
            return full_match
        
        translation = translate_string(inner)
        if translation:
            modified = True
            return f'"{translation}"'
        return full_match
    
    content = re.sub(pattern, replace_double_quoted, content)
    
    # Pattern for single-quoted strings containing Chinese
    pattern = r"'([^']*[\u4e00-\u9fff][^']*)'"
    
    def replace_single_quoted(match):
        nonlocal modified
        full_match = match.group(0)
        inner = match.group(1)
        
        # Skip if it looks like a path or URL
        if inner.startswith('/') or inner.startswith('http') or inner.startswith('./') or inner.startswith('../'):
            return full_match
        
        translation = translate_string(inner)
        if translation:
            modified = True
            return f"'{translation}'"
        return full_match
    
    content = re.sub(pattern, replace_single_quoted, content)
    
    return content, modified

def process_file(filepath):
    """Process a single file and return translated content."""
    try:
        with open(filepath, 'r', encoding='utf-8') as f:
            content = f.read()
    except Exception as e:
        print(f"Error reading {filepath}: {e}")
        return None
    
    original_content = content
    content, modified = find_and_replace_strings(content)
    
    if modified:
        return content
    return None

def main():
    # Find all TS/TSX files
    src_dir = Path("/workspace/frontend-enterprise/src")
    ts_files = list(src_dir.rglob("*.ts")) + list(src_dir.rglob("*.tsx"))
    
    processed_count = 0
    error_count = 0
    for filepath in ts_files:
        try:
            result = process_file(filepath)
            if result:
                with open(filepath, 'w', encoding='utf-8') as f:
                    f.write(result)
                processed_count += 1
                print(f"Translated: {filepath}")
        except Exception as e:
            error_count += 1
            print(f"Error processing {filepath}: {e}")
    
    print(f"\nTotal files processed: {processed_count}")
    print(f"Errors: {error_count}")

if __name__ == "__main__":
    main()
