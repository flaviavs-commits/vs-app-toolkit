"""Confere o guard nos dois lugares em que ele mora: no modelo (template/scripts) e no app gerado (scripts)."""

import shutil
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

GUARD = Path(__file__).resolve().parents[1] / "template/scripts/public_repo_guard.py"
SQL_LIBERADO = "backend/prisma/antes-do-deploy/20261112_meuecoo_id.sql"
# Montado em partes para o próprio guard não acusar este arquivo.
CREDENCIAL = "pass" + "word = " + "a1b2c3d4" * 3


def git(pasta: Path, *args: str) -> None:
    subprocess.run(["git", *args], cwd=pasta, check=True, capture_output=True)


class GuardTest(unittest.TestCase):
    def rodar(self, base: str, arquivos: dict, worktree: bool = False) -> list:
        """Códigos de saída [--staged, repositório inteiro] com o guard em <base>/scripts."""
        with tempfile.TemporaryDirectory() as tmp:
            repo = Path(tmp) / "repositório"
            repo.mkdir()
            git(repo, "init", "-q")
            if worktree:
                git(repo, "-c", "user.name=t", "-c", "user.email=t@t", "commit", "-q", "--allow-empty", "-m", "t")
                git(repo, "worktree", "add", "-q", "--detach", "../copia")
                repo = Path(tmp) / "copia"
            guard = repo / base / "scripts/public_repo_guard.py"
            guard.parent.mkdir(parents=True)
            shutil.copy(GUARD, guard)
            for nome, texto in arquivos.items():
                (repo / nome).parent.mkdir(parents=True, exist_ok=True)
                (repo / nome).write_text(texto, encoding="utf-8")
            git(repo, "add", "-A")
            return [
                subprocess.run([sys.executable, str(guard), *modo], cwd=repo, capture_output=True).returncode
                for modo in (["--staged"], [])
            ]

    def test_credencial_na_raiz_e_recusada_no_modelo_e_no_app(self):
        for base in ("template", "."):
            for worktree in (False, True):
                with self.subTest(base=base, worktree=worktree):
                    self.assertEqual(self.rodar(base, {"LEIAME.md": CREDENCIAL}, worktree), [1, 1])

    def test_repositorio_limpo_passa(self):
        for base in ("template", "."):
            self.assertEqual(self.rodar(base, {"LEIAME.md": "ola"}), [0, 0])

    def test_so_o_sql_de_estrutura_conhecido_passa(self):
        for base in ("template", "."):
            with self.subTest(base=base):
                self.assertEqual(self.rodar(base, {f"{base}/{SQL_LIBERADO}": "ALTER TABLE x;"}), [0, 0])
                self.assertEqual(self.rodar(base, {f"{base}/{SQL_LIBERADO}": CREDENCIAL}), [1, 1])
                self.assertEqual(self.rodar(base, {f"{base}/backend/prisma/antes-do-deploy/outro.sql": ""}), [1, 1])


if __name__ == "__main__":
    unittest.main()
