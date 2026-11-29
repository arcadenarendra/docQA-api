
import { extractPdfText } from './pdf.service.js';
import { cleanPdfText, chunkText } from './chunk.service.js';
import { generateBatchEmbeddings } from './batch-embedding.service.js';
import {
    saveDocumentWithChunks,
    updateDocumentStatus
} from '../repositories/document.repository.js';

export async function processDocument({
    documentId,
    userId,
    filePath,
    originalName,
    storedName,
    fileSize
}) {
    // Mark document as processing
    await updateDocumentStatus(
        documentId,
        userId,
        'processing'
    );

    // 1. Extract PDF text
    const extracted = await extractPdfText(filePath);

    // 2. Clean extracted text
    const cleanedText = cleanPdfText(extracted.text);

    if (!cleanedText) {
        throw new Error('No readable text found in the PDF');
    }

    // 3. Divide text into chunks
    const chunks = chunkText(cleanedText);

    if (chunks.length === 0) {
        throw new Error('Unable to create document chunks');
    }

    // 4. Generate embeddings
    const embeddedChunks = await generateBatchEmbeddings(chunks, {
        concurrency: 3
    });

    // 5. Save chunks against the existing document record
    const savedDocument = await saveDocumentWithChunks(
        {
            documentId,
            userId,
            originalName,
            storedName,
            fileSize,
            pageCount: extracted.pageCount
        },
        embeddedChunks
    );

    return {
        documentId: savedDocument.documentId,
        originalName,
        pageCount: extracted.pageCount,
        totalChunks: savedDocument.totalChunks,
        status: savedDocument.status
    };
}
