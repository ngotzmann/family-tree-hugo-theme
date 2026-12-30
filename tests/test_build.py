"""Build of the example site: builds, hides living people, renders evidence."""
import os
import shutil
import subprocess
import tempfile
import unittest

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
EXAMPLE = os.path.join(ROOT, 'exampleSite')
NAME = 'family-tree-hugo-theme'


@unittest.skipUnless(shutil.which('hugo'), 'hugo not installed')
class Build(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        # Build into a folder under the theme (the snap Hugo cannot read /tmp), and pass
        # themesDir/theme explicitly so the test also works if the clone has another name.
        cls.out = tempfile.mkdtemp(prefix='.test-public-', dir=ROOT)
        cls.r = subprocess.run(['hugo', '--source', EXAMPLE, '--themesDir', os.path.dirname(ROOT),
                                '--theme', os.path.basename(ROOT), '--destination', cls.out, '--quiet'],
                               capture_output=True, text=True)
        path = os.path.join(cls.out, 'index.html')
        cls.html = ''
        if os.path.isfile(path):
            with open(path, encoding='utf-8') as f:
                cls.html = f.read()

    @classmethod
    def tearDownClass(cls):
        shutil.rmtree(cls.out, ignore_errors=True)
        lock = os.path.join(EXAMPLE, '.hugo_build.lock')
        if os.path.isfile(lock):
            os.remove(lock)

    def test_build_succeeds(self):
        self.assertEqual(self.r.returncode, 0, self.r.stdout + self.r.stderr)
        self.assertTrue(self.html)

    def test_living_people_hidden(self):
        for leak in ('Alex', 'alex-doe', 'Mary Roe', 'mary-roe', '1985-04-02', '1956'):
            self.assertNotIn(leak, self.html)
        self.assertIn('living-1', self.html)

    def test_profiles_and_evidence(self):
        self.assertIn('id="p/joseph-doe"', self.html)
        self.assertIn('b-primary', self.html)
        self.assertIn('Oldtown (today Newfield)', self.html)
        self.assertIn('presumed', self.html)
        self.assertIn('id="p/sources"', self.html)

    def test_example_points_at_theme_by_folder_name(self):
        with open(os.path.join(EXAMPLE, 'hugo.toml'), encoding='utf-8') as f:
            self.assertIn('theme = "%s"' % NAME, f.read())


if __name__ == '__main__':
    unittest.main()
