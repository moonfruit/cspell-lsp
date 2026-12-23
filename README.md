# CSpell LSP

[CSpell](https://cspell.org/) spell checking and quick fixes for editors that support
the Language Server Protocol. This fork of [vlabo/cspell-lsp](https://github.com/vlabo/cspell-lsp)
keeps the `cspell-lsp --stdio` command.

Starting with 10.7.0, the server shares its major and minor versions with
`cspell-lib` and has its own patch number. For example, server 10.7.2 uses
CSpell 10.7.x. Each [release](https://github.com/moonfruit/cspell-lsp/releases)
lists the exact CSpell version. The jump from 2.0.0 to 10.7.0 changes the
versioning policy only. Both use `cspell-lib` 10.7.0.

## Install

Use Node.js 22.18.0 or newer.

```sh
npm install -g @moonfruit/cspell-lsp
```

If you previously installed the upstream package, both provide the same
executable. Check which one your editor finds on `PATH`.

## Arguments

```
--config, -c -> path to cspell.json config file. If not supplied the lsp will try to create a file in the root of the project. (optional)
--sortWords  -> Sorts the words in the config file (optional)
--stdio      -> Type of communication with the editor.
```

`cspell-lsp` also reads the global `cspell.json` in:

- Linux: `~/.config/cspell/`
- macOS: `~/Library/Preferences/cspell/`
- Windows: `%AppData%\cspell\Config\` -> Usually: `C:\Users\<username>\AppData\Roaming\cspell\config`

## Helix config
`helix/languages.toml:`  
```toml
[language-server.cspell]
command = "cspell-lsp"
args = ["--stdio"]

# Add for every language that you want to spell check
[[language]]
name = "rust"
language-servers = ["rust-analyzer", "cspell"]

[[language]]
name = "cpp"
language-servers = [ "clangd", "cspell" ]

[[language]]
name = "markdown"
language-servers = [ "marksman", "cspell" ]
```
For reference https://github.com/helix-editor/helix/blob/86023cf1e6c9ab12446061e40c838335c5790979/languages.toml

## Neovim config

With Neovim 0.11+ and [nvim-lspconfig](https://github.com/neovim/nvim-lspconfig),
enable the built-in server configuration.

```lua
vim.lsp.enable('cspell_ls')
```

## Build and test

Building and testing require Bun and Node.js 22.18.0 or newer.
The tests build the server and exercise `--stdio` with both runtimes.

```sh
npm ci
npm run typecheck
npm test
```

To build without running tests, use `bun run build`. Start the local server with
`bun --bun --no-install dist/cspell-lsp.js --stdio` or `node dist/cspell-lsp.js --stdio`.
`npm pack` rebuilds the server and includes the `cspell-lsp` executable.
Install the package with its dependencies so CSpell can resolve its dictionaries locally.
