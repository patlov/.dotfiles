local function backend_dir()
  local root = LazyVim.root()
  local backend = vim.fn.fnamemodify(root, ":t") == "backend" and root or root .. "/backend"
  if vim.fn.isdirectory(backend) == 1 then
    return backend
  end
  vim.notify("Python debugging requires a project with a backend directory", vim.log.levels.WARN)
  return require("dap").ABORT
end

local function backend_python()
  local backend = backend_dir()
  if backend == require("dap").ABORT then
    return backend
  end
  for _, python in ipairs({ backend .. "/.venv/bin/python", vim.fs.dirname(backend) .. "/.venv/bin/python" }) do
    if vim.fn.executable(python) == 1 then
      return python
    end
  end
  if vim.fn.executable("poetry") == 1 then
    local result = vim.system({ "poetry", "env", "info", "--executable" }, { cwd = backend, text = true }):wait()
    local python = vim.trim(result.stdout or "")
    if result.code == 0 and vim.fn.executable(python) == 1 then
      return python
    end
  end
  if vim.env.VIRTUAL_ENV then
    local python = vim.env.VIRTUAL_ENV .. "/bin/python"
    if vim.fn.executable(python) == 1 then
      return python
    end
  end
  vim.notify("No backend virtual environment found; create one with Poetry or .venv", vim.log.levels.WARN)
  return require("dap").ABORT
end

return {
  {
    "mfussenegger/nvim-dap",
    lazy = true,
    keys = {
      {
        "<leader>db",
        function()
          require("dap").toggle_breakpoint()
        end,
        desc = "Toggle Breakpoint",
      },
      {
        "<leader>dc",
        function()
          require("dap").continue()
        end,
        desc = "Run/Continue",
      },
      {
        "<leader>di",
        function()
          require("dap").step_into()
        end,
        desc = "Step Into",
      },
      {
        "<leader>do",
        function()
          require("dap").step_out()
        end,
        desc = "Step Out",
      },
      {
        "<leader>dO",
        function()
          require("dap").step_over()
        end,
        desc = "Step Over",
      },
      {
        "<leader>dr",
        function()
          require("dap").repl.toggle()
        end,
        desc = "Debug REPL",
      },
      {
        "<leader>dt",
        function()
          require("dap").terminate()
        end,
        desc = "Terminate",
      },
    },
    config = function()
      local dap = require("dap")
      dap.adapters.python = function(cb, config)
        if config.request == "attach" then
          cb({ type = "server", host = config.connect.host or "127.0.0.1", port = config.connect.port or 5678 })
        else
          cb({ type = "executable", command = config.pythonPath, args = { "-m", "debugpy.adapter" } })
        end
      end

      dap.configurations.python = {
        {
          type = "python",
          request = "launch",
          name = "Launch Backend API",
          program = function()
            local backend = backend_dir()
            return backend == dap.ABORT and dap.ABORT or backend .. "/main.py"
          end,
          cwd = backend_dir,
          pythonPath = backend_python,
          justMyCode = false,
          env = { UVICORN_RELOAD = "false", UVICORN_WORKERS = "1" },
          console = "integratedTerminal",
        },
        {
          type = "python",
          request = "attach",
          name = "Attach Backend API (5678)",
          cwd = backend_dir,
          connect = { host = "127.0.0.1", port = 5678 },
          pathMappings = { { localRoot = backend_dir, remoteRoot = backend_dir } },
          justMyCode = false,
        },
        {
          type = "python",
          request = "attach",
          name = "Attach Celery (5679)",
          cwd = backend_dir,
          connect = { host = "127.0.0.1", port = 5679 },
          pathMappings = { { localRoot = backend_dir, remoteRoot = backend_dir } },
          justMyCode = false,
        },
      }
    end,
  },
}
