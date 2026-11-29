return {
  "stevearc/conform.nvim",
  opts = function(_, opts)
    -- LazyVim owns format-on-save; tools read their project configuration.
    opts.formatters_by_ft.python = { "ruff_format" }
    local function oxfmt_root(_, ctx)
      return vim.fs.root(ctx.dirname, { ".oxfmtrc.json", ".oxfmtrc.jsonc", "oxfmt.config.ts" })
    end
    opts.formatters.oxfmt = { cwd = oxfmt_root, require_cwd = true }

    local prettier_condition = opts.formatters.prettier.condition
    opts.formatters.prettier.condition = function(self, ctx)
      return not oxfmt_root(self, ctx) and prettier_condition(self, ctx)
    end

    -- The Oxc extra covers JS/TS/JSON; Oxfmt also handles these project files.
    for _, ft in ipairs({ "css", "scss", "less", "html", "graphql", "yaml", "toml", "markdown", "markdown.mdx" }) do
      opts.formatters_by_ft[ft] = opts.formatters_by_ft[ft] or {}
      table.insert(opts.formatters_by_ft[ft], "oxfmt")
    end
  end,
}
