# Neovim

A lean LazyVim setup. Language extras are listed in `lazyvim.json`; custom
plugin specifications live in `lua/plugins/`.

## Included

- TypeScript/JavaScript, Python, Tailwind, Terraform, Docker, JSON, YAML,
  TOML, and Markdown support through LazyVim extras.
- Blink completion, Yanky clipboard history, CodeDiff (`:CodeDiff`), and
  instant current-line Git blame.
- Lazy-loaded Python backend/Celery debugging. `<leader>db` toggles a
  breakpoint, `<leader>dc` starts/continues, and `<leader>dt` terminates.
- No Hardtime restrictions, Precognition movement hints, or Supermaven AI.

LazyVim supplies most plugins; many are dependencies or load only when used.
Installed plugin directories are not necessarily active plugins. Use `:Lazy`
to inspect loading and `:Lazy profile` to investigate startup performance.

## Formatting

LazyVim owns format-on-save. Projects with an Oxfmt config use Oxfmt, not
Prettier; Oxlint provides lint diagnostics for projects with an Oxlint config.
The maintained integrations prefer project-local `node_modules/.bin` tools,
falling back to Mason/PATH when local dependencies are absent. Install a
project's npm dependencies to use its declared tool versions.

Prettier runs only in configured projects without an Oxfmt config. ESLint
activates only for ESLint projects and does not perform a second save-formatting
pass. Python uses Ruff. Tools read their normal project configuration.
Use `<leader>uf` to toggle autoformat and `:ConformInfo` to inspect formatters.

Mason installs required language servers and tools as the relevant plugins
load. Inspect them with `:Mason`. Terraform formatting also requires the
`terraform` executable; generic Packer/HCL formatting requires `packer`.

## Python debugging

Open the backend project or its repository root. Paths and the interpreter are
resolved when debugging starts, not during editor startup. Launch looks for
`backend/main.py` and a backend/repository `.venv` (including uv-managed
environments), then a Poetry environment, then an activated virtual environment.
Install `debugpy` in that environment. For uv projects, `uv sync` installs the
project's declared development dependencies.

Attach configurations retain API port **5678** and Celery port **5679**, with
matching local/remote backend paths. Remote containers with different paths
need project-specific path mappings.

The configuration is managed under `~/.dotfiles/home/.config/nvim` and linked
into `~/.config/nvim`. Keep local overrides in the repository so they survive
relinking on another machine.
