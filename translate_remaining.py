#!/usr/bin/env python3
"""
Translate remaining Chinese text in TSX files - handles JSX text nodes and attributes.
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
    
    # Try stripping whitespace for matching, then restore
    stripped = zh_string.strip()
    if stripped and stripped in zh_to_en:
        translated = zh_to_en[stripped]
        # Preserve original whitespace
        leading = ''
        trailing = ''
        if zh_string != stripped:
            leading_match = re.match(r'^\s+', zh_string)
            trailing_match = re.search(r'\s+$', zh_string)
            if leading_match:
                leading = leading_match.group(0)
            if trailing_match:
                trailing = trailing_match.group(0)
        return f'{leading}{translated}{trailing}'
    
    return None

def process_content(content):
    """Process file content and translate Chinese strings."""
    modified = False
    
    # Pattern 1: Double-quoted strings with Chinese (including JSX attributes)
    def replace_dq(match):
        nonlocal modified
        full = match.group(0)
        inner = match.group(1)
        
        # Skip paths, URLs, imports
        if '/' in inner and (inner.startswith('/') or inner.startswith('./') or inner.startswith('../') or 'http' in inner):
            return full
        # Skip code-like strings
        if re.match(r'^[a-zA-Z_][a-zA-Z0-9_]*$', inner):
            return full
            
        trans = translate_string(inner)
        if trans and trans != inner:
            modified = True
            return f'"{trans}"'
        return full
    
    content = re.sub(r'"([^"]*[\u4e00-\u9fff][^"]*)"', replace_dq, content)
    
    # Pattern 2: Single-quoted strings with Chinese
    def replace_sq(match):
        nonlocal modified
        full = match.group(0)
        inner = match.group(1)
        
        # Skip paths
        if '/' in inner and (inner.startswith('/') or inner.startswith('./') or inner.startswith('../')):
            return full
            
        trans = translate_string(inner)
        if trans and trans != inner:
            modified = True
            return f"'{trans}'"
        return full
    
    content = re.sub(r"'([^']*[\u4e00-\u9fff][^']*)'", replace_sq, content)
    
    # Pattern 3: JSX text content between tags (simplified - handles single line)
    def replace_jsx_text(match):
        nonlocal modified
        open_tag = match.group(1)
        text = match.group(2)
        close_tag = match.group(3)
        
        # Skip if text is mostly whitespace or contains code patterns
        if not text.strip() or '{' in text or '}' in text:
            return match.group(0)
        
        trans = translate_string(text)
        if trans and trans != text:
            modified = True
            return f'{open_tag}{trans}{close_tag}'
        return match.group(0)
    
    # Match opening tag, text content, closing tag on same line
    content = re.sub(r'(>[^<]*)([\u4e00-\u9fff][^<]*?)(</[^>]+>)', replace_jsx_text, content)
    
    return content, modified

def process_file(filepath):
    """Process a single file."""
    try:
        with open(filepath, 'r', encoding='utf-8') as f:
            content = f.read()
    except Exception as e:
        return None
    
    result, modified = process_content(content)
    if modified:
        return result
    return None

def main():
    src_dir = Path("/workspace/frontend-enterprise/src")
    ts_files = list(src_dir.rglob("*.ts")) + list(src_dir.rglob("*.tsx"))
    
    processed_count = 0
    for filepath in ts_files:
        result = process_file(filepath)
        if result:
            with open(filepath, 'w', encoding='utf-8') as f:
                f.write(result)
            processed_count += 1
            print(f"Translated: {filepath}")
    
    print(f"\nTotal files processed: {processed_count}")

if __name__ == "__main__":
    main()
