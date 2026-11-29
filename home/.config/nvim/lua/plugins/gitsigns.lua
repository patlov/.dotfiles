return {
  "lewis6991/gitsigns.nvim",
  opts = {
    current_line_blame = true, -- enable inline blame
    current_line_blame_opts = {
      virt_text = true,
      virt_text_pos = "eol", -- show at end of line
      delay = 0, -- no delay
      ignore_whitespace = false,
    },
  },
}
