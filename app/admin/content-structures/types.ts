export interface FieldDefinition {
    key: string;
    label: string;
    type: 'text' | 'textarea' | 'url' | 'image';
    value?: string;
    placeholder?: string;
}

export interface ListDefinition {
    key: string;
    label: string;
    items: Record<string, unknown>[];
    itemFields?: string[];
}

export interface SectionDefinition {
    section: string;
    fields: FieldDefinition[];
    list?: ListDefinition;
}

export interface PageDefinition {
    slug: string;
    name: string;
    path: string;
    category: string;
    status: 'Published' | 'Draft' | 'Archived';
    updated: string;
    structure: SectionDefinition[];
}