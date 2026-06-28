import os
import fitz  # PyMuPDF
import pandas as pd
from docx import Document

def parse_pdf(file_path: str):
    """
    Parses a PDF file page by page using PyMuPDF.
    """
    doc = fitz.open(file_path)
    pages = []
    for i, page in enumerate(doc):
        text = page.get_text()
        if text.strip():
            pages.append({
                "text": text.strip(),
                "page_number": i + 1
            })
    return pages

def parse_docx(file_path: str):
    """
    Parses a DOCX file and groups paragraphs into readable text blocks.
    """
    doc = Document(file_path)
    blocks = []
    current_block = []
    current_len = 0
    block_idx = 1
    
    for para in doc.paragraphs:
        text = para.text.strip()
        if text:
            current_block.append(text)
            current_len += len(text)
            if current_len >= 1500:
                blocks.append({
                    "text": "\n".join(current_block),
                    "page_number": block_idx
                })
                current_block = []
                current_len = 0
                block_idx += 1
                
    if current_block:
        blocks.append({
            "text": "\n".join(current_block),
            "page_number": block_idx
        })
    return blocks

def parse_csv(file_path: str):
    """
    Parses a CSV file and converts records into a structured key-value text format.
    Groups rows in batches of 10 for better chunk context.
    """
    df = pd.read_csv(file_path)
    pages = []
    rows_per_page = 10
    
    for i in range(0, len(df), rows_per_page):
        batch = df.iloc[i:i+rows_per_page]
        batch_text = ""
        for idx, row in batch.iterrows():
            row_str = " | ".join([f"{col}: {val}" for col, val in row.items() if pd.notna(val)])
            batch_text += f"Row {idx + 1}: {row_str}\n"
        
        if batch_text.strip():
            pages.append({
                "text": batch_text.strip(),
                "page_number": (i // rows_per_page) + 1
            })
    return pages

def parse_txt(file_path: str):
    """
    Parses a plain text file, splitting by double newlines into blocks of text.
    """
    with open(file_path, "r", encoding="utf-8", errors="ignore") as f:
        content = f.read()
        
    paragraphs = content.split("\n\n")
    pages = []
    current_page = []
    current_len = 0
    page_idx = 1
    
    for para in paragraphs:
        text = para.strip()
        if text:
            current_page.append(text)
            current_len += len(text)
            if current_len >= 1500:
                pages.append({
                    "text": "\n\n".join(current_page),
                    "page_number": page_idx
                })
                current_page = []
                current_len = 0
                page_idx += 1
                
    if current_page:
        pages.append({
            "text": "\n\n".join(current_page),
            "page_number": page_idx
        })
    return pages

def extract_document_text(file_path: str, filename: str):
    """
    Detects file extension and routes it to the appropriate parser.
    Returns a list of dicts: [{"text": str, "page_number": int}]
    """
    ext = os.path.splitext(filename.lower())[1]
    if ext == ".pdf":
        return parse_pdf(file_path)
    elif ext == ".docx":
        return parse_docx(file_path)
    elif ext == ".csv":
        return parse_csv(file_path)
    elif ext in [".txt", ".log", ".md"]:
        return parse_txt(file_path)
    else:
        raise ValueError(f"Unsupported file format: {ext}")
