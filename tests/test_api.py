import tempfile
import unittest
from pathlib import Path
from fastapi.testclient import TestClient
import app


class LedgerTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.old_db = app.DB
        app.DB = Path(self.temp.name) / 'test.db'
        self.client = TestClient(app.app, base_url='http://localhost')
        self.headers = {'X-MoneyFlow-Local': '1', 'Origin': 'http://localhost'}
        self.state = {'transactions': [{'id':'a','date':'2026-12-03','type':'income','category':'Salary','amount':80000.25,'person':'','note':''}], 'plans':{'2026-12':{'income':80000}},'revision':0}

    def tearDown(self):
        self.client.close()
        app.DB = self.old_db
        self.temp.cleanup()

    def test_persist_and_conflict(self):
        self.assertEqual(self.client.get('/api/state').json()['revision'], 0)
        self.assertEqual(self.client.put('/api/state',json=self.state,headers=self.headers).status_code,200)
        saved=self.client.get('/api/state').json()
        self.assertEqual(saved['transactions'][0]['amount'],80000.25)
        self.assertEqual(saved['plans']['2026-12']['income'],80000)
        self.assertEqual(self.client.put('/api/state',json=self.state,headers=self.headers).status_code,409)
        saved['transactions']=[]
        self.assertEqual(self.client.put('/api/state',json=saved,headers=self.headers).status_code,200)
        self.assertEqual(self.client.get('/api/state').json()['transactions'],[])

    def test_invalid_write_preserves_data(self):
        self.state['transactions'][0]['amount']=-1
        self.assertEqual(self.client.put('/api/state',json=self.state,headers=self.headers).status_code,422)
        self.assertEqual(self.client.get('/api/state').json()['revision'],0)

    def test_opening_balances_round_trip_and_clear(self):
        self.assertEqual(self.client.get('/api/state').json()['openingBalances'], {})
        self.state['openingBalances'] = {'2026-11': -100.25, '2026-12': 0}
        self.assertEqual(self.client.put('/api/state', json=self.state, headers=self.headers).status_code, 200)
        saved = self.client.get('/api/state').json()
        self.assertEqual(saved['openingBalances'], self.state['openingBalances'])

        legacy = {key: value for key, value in saved.items() if key != 'openingBalances'}
        self.assertEqual(self.client.put('/api/state', json=legacy, headers=self.headers).status_code, 200)
        saved = self.client.get('/api/state').json()
        self.assertEqual(saved['openingBalances'], self.state['openingBalances'])

        saved['openingBalances'] = {'2026-12': 0.001}
        self.assertEqual(self.client.put('/api/state', json=saved, headers=self.headers).status_code, 422)
        self.assertEqual(self.client.get('/api/state').json()['openingBalances'], self.state['openingBalances'])

        saved['openingBalances'] = {}
        self.assertEqual(self.client.put('/api/state', json=saved, headers=self.headers).status_code, 200)
        self.assertEqual(self.client.get('/api/state').json()['openingBalances'], {})

    def test_cross_origin(self):
        self.assertEqual(self.client.put('/api/state',json=self.state).status_code,403)
        self.assertEqual(self.client.put('/api/state',json=self.state,headers={**self.headers,'Origin':'https://evil.example'}).status_code,403)
        self.assertEqual(self.client.get('/api/state',headers={'host':'evil.example'}).status_code,400)

    def test_frontend(self):
        self.assertEqual(self.client.get('/').status_code,200)
        self.assertEqual(self.client.get('/app.js').status_code,200)
        self.assertIn('no-store',self.client.get('/').headers['cache-control'])


if __name__ == '__main__':
    unittest.main()
