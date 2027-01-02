import type { Plugin, Parser, Printer, SupportLanguage, SupportOption, AstPath, Doc, ParserOptions } from 'prettier';
import { version as prettierVersion } from 'prettier';
import { printers as estreePrinters } from 'prettier/plugins/estree';
import { parsers as typescriptParsers } from 'prettier/plugins/typescript';

// Compatibility check for Prettier version >= 3
try {
  const majorVersion = parseInt(prettierVersion.split('.')[0], 10);
  if (majorVersion < 3) {
    throw new Error(
      `prettier-plugin-one-line-imports requires Prettier version 3.0.0 or higher. ` +
        `You are using version ${prettierVersion}. ` +
        `Please upgrade Prettier to use this plugin.`
    );
  }
} catch (error) {
  throw new Error(
    `prettier-plugin-one-line-imports failed to parse Prettier version. ` +
      `Please use Prettier 3.0.0 or higher to use this plugin.`
  );
}

/**
 * Recursively replaces Line elements in Doc arrays with what they print when flat
 * (nothing for soft lines, e.g. with bracketSpacing: false, otherwise a single space)
 * but preserves comments and their formatting
 */
function removeLinesFromDoc(doc: Doc): Doc {
  // If doc is a string, return as is
  if (typeof doc === 'string') {
    return doc;
  }

  if (Array.isArray(doc)) {
    return doc.map((item) => {
      if (typeof item === 'object' && item !== null && 'type' in item) {
        if (item.type === 'line') {
          return item.soft ? '' : ' ';
        }
      }
      return removeLinesFromDoc(item);
    });
  }

  if (typeof doc === 'object' && doc !== null && 'type' in doc) {
    const docCommand = doc as any;

    if (docCommand.contents) {
      return {
        ...docCommand,
        contents: removeLinesFromDoc(docCommand.contents)
      };
    }

    if (docCommand.type === 'fill' && docCommand.parts) {
      return {
        ...docCommand,
        parts: removeLinesFromDoc(docCommand.parts)
      };
    }

    if (docCommand.type === 'if-break') {
      return removeLinesFromDoc(docCommand.flatContents ?? '');
    }

    if (docCommand.type === 'group' && docCommand.expandedStates) {
      return {
        ...docCommand,
        expandedStates: removeLinesFromDoc(docCommand.expandedStates)
      };
    }

    return docCommand;
  }

  return doc;
}

/**
 * Returns true if the import has comments that flattening could break: any comments on specifiers,
 * or comments before the source, an attribute or its value. Prettier can end the latter with a line
 * break that must be kept, otherwise a line comment would swallow the rest of the import.
 */
function hasCommentsToPreserve(node: any): boolean {
  const specifiers: any[] = node.specifiers ?? [];
  const attributes: any[] = node.attributes ?? [];
  const others = [node.source, ...attributes, ...attributes.map((attribute) => attribute.value)];

  return (
    specifiers.some((specifier) => specifier.comments?.length > 0) ||
    others.some((other) => other.comments?.some((comment: any) => comment.leading))
  );
}

const languages: SupportLanguage[] = [
  {
    name: 'TypeScript',
    parsers: ['typescript'],
    extensions: ['.ts'],
    vscodeLanguageIds: ['typescript']
  },
  {
    name: 'TypeScript JSX',
    parsers: ['typescript-jsx'],
    extensions: ['.tsx'],
    vscodeLanguageIds: ['typescriptreact']
  }
];

const parsers: Record<string, Parser> = {
  typescript: { ...typescriptParsers.typescript },
  'typescript-jsx': { ...typescriptParsers.typescript }
};

const printers: Record<string, Printer> = {
  estree: {
    ...estreePrinters.estree,
    print: (
      path: AstPath<any>,
      options: ParserOptions<any>,
      print: (path: AstPath<any>) => Doc,
      args?: unknown
    ): Doc => {
      const node = path.getNode();
      let printed = estreePrinters.estree.print(path, options, print, args);

      if (node.type === 'ImportDeclaration') {
        if (!hasCommentsToPreserve(node)) {
          printed = removeLinesFromDoc(printed);
        }
      }
      return printed;
    }
  }
};

const plugin: Plugin = {
  parsers,
  languages,
  printers
};

export default plugin;
