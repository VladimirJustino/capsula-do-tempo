const express = require('express');
const multer = require('multer');
const cors = require('cors');
const path = require('path');
const fs = require('fs');

const app = express();
const PASTA = path.join(__dirname, 'capsulas');
const BANCO = path.join(__dirname, 'capsulas.json');
fs.mkdirSync(PASTA, { recursive: true });

// Metadados salvos em disco para não sumirem ao reiniciar
const capsulas = fs.existsSync(BANCO) ? JSON.parse(fs.readFileSync(BANCO, 'utf8')) : {};

app.use(cors({ exposedHeaders: ['Content-Disposition'] }));
app.use(express.static(path.join(__dirname, 'public')));

const upload = multer({
    storage: multer.diskStorage({
        destination: PASTA,
        filename: (req, file, cb) =>
            cb(null, Date.now() + '-' + Math.round(Math.random() * 1e9) + path.extname(file.originalname))
    }),
    limits: { fileSize: 100 * 1024 * 1024 } // 100 MB
});

app.post('/upload', upload.single('arquivo'), (req, res) => {
    if (!req.file) return res.status(400).json({ erro: 'Nenhum arquivo enviado.' });

    const data = req.body.dataAbertura || '';
    if (!/^\d{4}-\d{2}-\d{2}$/.test(data) || isNaN(new Date(`${data}T00:00:00`))) {
        fs.unlinkSync(req.file.path);
        return res.status(400).json({ erro: 'Data de abertura inválida.' });
    }

    const id = req.file.filename;
    capsulas[id] = {
        // Corrige acentos no nome do arquivo
        nomeOriginal: Buffer.from(req.file.originalname, 'latin1').toString('utf8'),
        dataAbertura: data
    };
    fs.writeFileSync(BANCO, JSON.stringify(capsulas, null, 2));
    res.json({ mensagem: 'Cápsula criada com sucesso!', id });
});

app.get('/abrir/:id', (req, res) => {
    const { id } = req.params;
    if (!Object.hasOwn(capsulas, id)) return res.status(404).json({ erro: 'Cápsula não encontrada.' });

    const abertura = new Date(`${capsulas[id].dataAbertura}T00:00:00`);
    if (new Date() < abertura) {
        return res.status(403).json({
            erro: 'Esta cápsula ainda está trancada!',
            disponivelEm: abertura.toLocaleDateString('pt-BR')
        });
    }
    res.download(path.join(PASTA, id), capsulas[id].nomeOriginal);
});

app.use((erro, req, res, next) => {
    console.error(erro);
    res.status(erro.code === 'LIMIT_FILE_SIZE' ? 413 : 500).json({
        erro: erro.code === 'LIMIT_FILE_SIZE' ? 'O arquivo passa de 100 MB.' : 'Erro interno no servidor.'
    });
});

app.listen(3000, () => console.log('Abra no navegador: http://localhost:3000'));
